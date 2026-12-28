import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/require-admin";
import {
  isMissingTable,
  MISSING_TABLE_ERROR,
  readMethodForm,
  removeQr,
  uploadQr,
} from "../shared";

export const dynamic = "force-dynamic";

async function loadMethod(id: string) {
  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("payment_methods")
    .select("id, qr_image_path")
    .eq("id", id)
    .maybeSingle();
  return { supabase, method: data, error };
}

/**
 * Updates a payment method. Multipart form. A new qr_image replaces the old
 * picture; remove_qr=true clears it.
 */
export async function PATCH(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const gate = requireAdmin(request);
  if ("denied" in gate) return gate.denied;

  const { id } = await params;

  try {
    const { supabase, method, error: lookupError } = await loadMethod(id);
    if (lookupError) {
      const message = isMissingTable(lookupError.message)
        ? MISSING_TABLE_ERROR
        : lookupError.message;
      return NextResponse.json({ error: message }, { status: 500 });
    }
    if (!method) {
      return NextResponse.json({ error: "Payment method not found" }, { status: 404 });
    }

    const form = await request.formData();
    const parsed = readMethodForm(form);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const qr = await uploadQr(form);
    if (qr && "error" in qr) {
      return NextResponse.json({ error: qr.error }, { status: 400 });
    }

    const removeOld = qr !== null || form.get("remove_qr") === "true";
    const updates: Record<string, unknown> = {
      ...parsed.fields,
      updated_at: new Date().toISOString(),
    };
    if (removeOld) {
      updates.qr_image_url = qr?.url ?? null;
      updates.qr_image_path = qr?.path ?? null;
    }

    const { data, error } = await supabase
      .from("payment_methods")
      .update(updates)
      .eq("id", method.id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    // Only after the row points at the new picture, so a failed save never
    // leaves a method without its QR code.
    if (removeOld) await removeQr(method.qr_image_path);

    return NextResponse.json({ method: data });
  } catch (error) {
    console.error("Payment method update error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

/**
 * Deletes a payment method. Bookings that used it keep their reference
 * (payment_method_id is set to null), so turning a method off is usually the
 * better choice; the admin page offers both.
 */
export async function DELETE(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const gate = requireAdmin(request);
  if ("denied" in gate) return gate.denied;

  const { id } = await params;
  const { supabase, method, error: lookupError } = await loadMethod(id);
  if (lookupError) {
    return NextResponse.json({ error: lookupError.message }, { status: 500 });
  }
  if (!method) {
    return NextResponse.json({ error: "Payment method not found" }, { status: 404 });
  }

  const { error } = await supabase.from("payment_methods").delete().eq("id", method.id);
  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  await removeQr(method.qr_image_path);
  return NextResponse.json({ deleted: true });
}
