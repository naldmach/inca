import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyToken } from "@/lib/auth";
import {
  checkImage,
  imageExtension,
  PROOF_BUCKET,
  PUBLIC_METHOD_COLUMNS,
} from "@/lib/payments";
import { keyMatches, readAccessKey } from "@/lib/booking-access";

// Force dynamic rendering for this route
export const dynamic = "force-dynamic";

// Resolves the booking only when the caller may see it: the guest holding the
// booking's private link (access key), the account that made it, or an
// admin. The account name, number and QR code of each payment method ride on
// this response, so this check keeps them from anyone with just a booking id.
async function loadOwnBooking(request: NextRequest, id: string) {
  if (!/^\d+$/.test(id)) {
    return { error: "Booking not found", status: 404 } as const;
  }

  const token = request.cookies.get("auth-token")?.value;
  const decoded = token ? verifyToken(token) : null;
  const key = readAccessKey(request, id);

  if (!decoded && !key) {
    return {
      error: "Open this booking from the private link you got when you booked.",
      status: 401,
    } as const;
  }

  const supabase = createAdminClient();
  const { data: booking, error } = await supabase
    .from("bookings")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error || !booking) {
    return { error: "Booking not found", status: 404 } as const;
  }

  const allowed =
    keyMatches(key, booking.access_token_hash) ||
    (decoded &&
      (decoded.role === "admin" ||
        (booking.user_id != null && booking.user_id === decoded.id)));

  if (!allowed) {
    return { error: "Booking not found", status: 404 } as const;
  }

  return { booking, decoded, supabase } as const;
}

export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const result = await loadOwnBooking(request, id);

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const { booking, supabase } = result;

  const [{ data: property }, { data: methods }] = await Promise.all([
    supabase
      .from("properties")
      .select("id, title, city, price, images")
      .eq("id", booking.property_id)
      .maybeSingle(),
    supabase
      .from("payment_methods")
      .select(PUBLIC_METHOD_COLUMNS)
      .eq("is_active", true)
      .order("sort_order", { ascending: true })
      .order("id", { ascending: true }),
  ]);

  // The screenshot path is internal; the guest only needs to know one was sent.
  const visible: Record<string, unknown> = { ...booking };
  delete visible.payment_proof_path;
  delete visible.access_token_hash;

  return NextResponse.json({
    booking: { ...visible, has_proof: Boolean(booking.payment_proof_path) },
    property,
    paymentMethods: methods || [],
  });
}

/**
 * The guest says they've paid. Multipart form:
 *   paymentMethodId  which method they used (required)
 *   paymentReference the reference number from the app or bank (required)
 *   proof            a screenshot of the payment (optional image)
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const result = await loadOwnBooking(request, id);

  if ("error" in result) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }

  const { booking, supabase } = result;

  if (booking.payment_status === "confirmed") {
    return NextResponse.json(
      { error: "This booking is already paid and confirmed" },
      { status: 409 }
    );
  }

  try {
    const form = await request.formData();
    const methodId = Number(form.get("paymentMethodId"));
    const rawReference = form.get("paymentReference");
    const reference =
      typeof rawReference === "string" ? rawReference.trim() : "";

    const { data: method } = methodId
      ? await supabase
          .from("payment_methods")
          .select("id, kind, is_active")
          .eq("id", methodId)
          .maybeSingle()
      : { data: null };

    if (!method || !method.is_active) {
      return NextResponse.json(
        { error: "Choose how you paid" },
        { status: 400 }
      );
    }

    if (!reference || reference.length > 100) {
      return NextResponse.json(
        { error: "Enter the reference number from your payment" },
        { status: 400 }
      );
    }

    let proofPath: string | null = booking.payment_proof_path ?? null;
    const proof = form.get("proof");
    if (proof instanceof File && proof.size > 0) {
      const problem = checkImage(proof);
      if (problem) {
        return NextResponse.json({ error: problem }, { status: 400 });
      }

      const path = `booking-${booking.id}/${crypto.randomUUID()}.${imageExtension(proof)}`;
      const { error: uploadError } = await supabase.storage
        .from(PROOF_BUCKET)
        .upload(path, proof, { contentType: proof.type, upsert: false });

      if (uploadError) {
        console.error("Proof upload error:", uploadError);
        return NextResponse.json(
          { error: "Could not upload the screenshot. Try again, or submit without it." },
          { status: 500 }
        );
      }

      // A resubmission replaces the earlier screenshot.
      if (proofPath) {
        await supabase.storage.from(PROOF_BUCKET).remove([proofPath]);
      }
      proofPath = path;
    }

    const { data: updated, error } = await supabase
      .from("bookings")
      .update({
        payment_method_id: method.id,
        payment_method: method.kind,
        payment_reference: reference,
        payment_proof_path: proofPath,
        payment_submitted_at: new Date().toISOString(),
        payment_status: "submitted",
      })
      .eq("id", booking.id)
      .select("id, payment_status, payment_method, payment_method_id, payment_reference")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({
      booking: { ...updated, has_proof: Boolean(proofPath) },
    });
  } catch (error) {
    console.error("Payment submission error:", error);
    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
