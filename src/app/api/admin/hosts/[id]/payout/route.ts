import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCommissionPercent, paidBookingsFor, splitBookings } from "@/lib/host-earnings";

export const dynamic = "force-dynamic";

/**
 * Marks everything owed to one host as paid out. The admin sends the money
 * herself (bank or e-wallet); this only records that she did. Admin only.
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const gate = requireAdmin(request);
  if ("denied" in gate) return gate.denied;

  const hostId = Number((await params).id);
  if (!hostId) return NextResponse.json({ error: "Unknown host" }, { status: 400 });

  const supabase = createAdminClient();
  const { data: listings, error } = await supabase
    .from("properties")
    .select("id")
    .eq("user_id", hostId);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const percent = await getCommissionPercent(supabase);
  const unpaid = (await paidBookingsFor(supabase, (listings || []).map((l) => l.id))).filter(
    (b) => !b.host_paid_at
  );
  if (unpaid.length === 0) {
    return NextResponse.json({ error: "Nothing is owed to this host" }, { status: 409 });
  }

  const { totals } = splitBookings(unpaid, percent);
  const now = new Date().toISOString();

  // Keep the percentage that applied, then mark the payout
  const noPercent = unpaid.filter((b) => b.commission_percent === null).map((b) => b.id);
  if (noPercent.length) {
    const { error: pctError } = await supabase
      .from("bookings")
      .update({ commission_percent: percent })
      .in("id", noPercent);
    if (pctError) return NextResponse.json({ error: pctError.message }, { status: 500 });
  }

  const { error: payError } = await supabase
    .from("bookings")
    .update({ host_paid_at: now })
    .in("id", unpaid.map((b) => b.id))
    .is("host_paid_at", null);
  if (payError) return NextResponse.json({ error: payError.message }, { status: 500 });

  console.log(
    JSON.stringify({ event: "host.payout_marked", host_id: hostId, amount: totals.hostShare, bookings: unpaid.length, actor_id: gate.decoded.id })
  );

  return NextResponse.json({ paid: totals.hostShare, bookings: unpaid.length, paidAt: now });
}
