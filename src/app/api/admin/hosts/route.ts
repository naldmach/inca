import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { getCommissionPercent, paidBookingsFor, splitBookings } from "@/lib/host-earnings";

export const dynamic = "force-dynamic";

/**
 * Every host with their listings, paid bookings and what they're still owed.
 * A host is anyone other than an admin who has a listing or a host account.
 * Admin only.
 */
export async function GET(request: NextRequest) {
  const gate = requireAdmin(request);
  if ("denied" in gate) return gate.denied;

  const supabase = createAdminClient();

  const { data: properties, error: propError } = await supabase
    .from("properties")
    .select("id, title, city, status, user_id")
    .not("user_id", "is", null);
  if (propError) return NextResponse.json({ error: propError.message }, { status: 500 });

  const ownerIds = Array.from(new Set((properties || []).map((p) => p.user_id as number)));
  const { data: users, error: userError } = await supabase
    .from("users")
    .select("id, name, email, role, created_at, host_approved_at")
    .or(`role.eq.host${ownerIds.length ? `,id.in.(${ownerIds.join(",")})` : ""}`);
  if (userError) {
    const missing = /host_approved_at/.test(userError.message);
    return NextResponse.json(
      {
        error: missing
          ? "The host columns are missing. Run database/add-host-payouts.sql in the Supabase SQL Editor."
          : userError.message,
      },
      { status: 500 }
    );
  }

  const hosts = (users || []).filter((u) => u.role !== "admin");
  const percent = await getCommissionPercent(supabase);

  try {
    const result = await Promise.all(
      hosts.map(async (host) => {
        const listings = (properties || []).filter((p) => p.user_id === host.id);
        const byId = new Map(listings.map((l) => [l.id, l.title]));
        const split = splitBookings(
          await paidBookingsFor(supabase, listings.map((l) => l.id)),
          percent
        );
        return {
          id: host.id,
          name: host.name,
          email: host.email,
          joined: host.created_at,
          approved: Boolean(host.host_approved_at),
          listings: listings.map((l) => ({ id: l.id, title: l.title, city: l.city, status: l.status })),
          bookings: split.rows.map((r) => ({ ...r, listing: byId.get(r.property_id) || "" })),
          totals: split.totals,
        };
      })
    );
    result.sort((a, b) => b.totals.owed - a.totals.owed || a.name.localeCompare(b.name));
    return NextResponse.json({ commissionPercent: percent, hosts: result });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return NextResponse.json(
      {
        error: /commission_percent|host_paid_at/.test(message)
          ? "The payout columns are missing. Run database/add-host-payouts.sql in the Supabase SQL Editor."
          : message,
      },
      { status: 500 }
    );
  }
}
