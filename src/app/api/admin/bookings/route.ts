import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyToken } from "@/lib/auth";
import { PROOF_BUCKET } from "@/lib/payments";

// Force dynamic rendering for this route
export const dynamic = "force-dynamic";

/** Host view of every booking, newest first. Admin only. */
export async function GET(request: NextRequest) {
  const token = request.cookies.get("auth-token")?.value;
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const decoded = verifyToken(token);
  if (!decoded) {
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }

  if (decoded.role !== "admin") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const supabase = createAdminClient();
  const { data: bookings, error } = await supabase
    .from("bookings")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(200);

  if (error) {
    if (/payment_status|user_id|nights/.test(error.message)) {
      return NextResponse.json(
        {
          error:
            "The bookings table is missing the payment columns. Run database/add-booking-payments.sql in the Supabase SQL Editor.",
        },
        { status: 500 }
      );
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // Attach titles without an N+1: one lookup for the properties referenced.
  const ids = [...new Set((bookings || []).map((b) => b.property_id))];
  const { data: properties } = ids.length
    ? await supabase.from("properties").select("id, title, city").in("id", ids)
    : { data: [] };

  const byId = new Map((properties || []).map((p) => [p.id, p]));

  // Which payment method each booking used, by name.
  const methodIds = [
    ...new Set((bookings || []).map((b) => b.payment_method_id).filter(Boolean)),
  ];
  const { data: methods } = methodIds.length
    ? await supabase
        .from("payment_methods")
        .select("id, kind, label")
        .in("id", methodIds)
    : { data: [] };
  const methodById = new Map((methods || []).map((m) => [m.id, m]));

  // Payment screenshots sit in a private bucket. Signed links last an hour,
  // long enough to check them from this page.
  const proofPaths = (bookings || [])
    .map((b) => b.payment_proof_path)
    .filter((p): p is string => Boolean(p));
  const proofUrlByPath = new Map<string, string>();
  if (proofPaths.length) {
    const { data: signed } = await supabase.storage
      .from(PROOF_BUCKET)
      .createSignedUrls(proofPaths, 60 * 60);
    for (const item of signed || []) {
      if (item.path && item.signedUrl) proofUrlByPath.set(item.path, item.signedUrl);
    }
  }

  return NextResponse.json({
    bookings: (bookings || []).map((b) => ({
      ...b,
      payment_proof_path: undefined,
      access_token_hash: undefined,
      property: byId.get(b.property_id) ?? null,
      payment_method_info: b.payment_method_id
        ? methodById.get(b.payment_method_id) ?? null
        : null,
      payment_proof_url: b.payment_proof_path
        ? proofUrlByPath.get(b.payment_proof_path) ?? null
        : null,
    })),
  });
}
