import type { SupabaseClient } from "@supabase/supabase-js";

export const COMMISSION_KEY = "commission_percent";

/** The admin's percentage, or 0 when it hasn't been set yet. */
export async function getCommissionPercent(supabase: SupabaseClient): Promise<number> {
  const { data } = await supabase
    .from("site_settings")
    .select("value")
    .eq("key", COMMISSION_KEY)
    .maybeSingle();
  const value = Number(data?.value);
  return Number.isFinite(value) && value >= 0 && value <= 100 ? value : 0;
}

export interface PaidBooking {
  id: number;
  property_id: number;
  guest_name: string;
  check_in: string;
  check_out: string;
  total_price: number | string;
  commission_percent: number | string | null;
  host_paid_at: string | null;
}

export interface BookingSplit {
  id: number;
  property_id: number;
  guest_name: string;
  check_in: string;
  check_out: string;
  total: number;
  percent: number;
  adminShare: number;
  hostShare: number;
  paidOut: boolean;
  paidAt: string | null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** Splits each paid booking into the admin's share and the host's share. */
export function splitBookings(bookings: PaidBooking[], currentPercent: number) {
  const rows: BookingSplit[] = bookings.map((b) => {
    const total = Number(b.total_price) || 0;
    const stored = b.commission_percent === null ? NaN : Number(b.commission_percent);
    const percent = Number.isFinite(stored) ? stored : currentPercent;
    const adminShare = round2((total * percent) / 100);
    return {
      id: b.id,
      property_id: b.property_id,
      guest_name: b.guest_name,
      check_in: b.check_in,
      check_out: b.check_out,
      total,
      percent,
      adminShare,
      hostShare: round2(total - adminShare),
      paidOut: Boolean(b.host_paid_at),
      paidAt: b.host_paid_at,
    };
  });

  const sum = (pick: (r: BookingSplit) => number, only?: (r: BookingSplit) => boolean) =>
    round2(rows.filter(only || (() => true)).reduce((acc, r) => acc + pick(r), 0));

  return {
    rows,
    totals: {
      bookings: rows.length,
      total: sum((r) => r.total),
      adminShare: sum((r) => r.adminShare),
      hostShare: sum((r) => r.hostShare),
      paidOut: sum((r) => r.hostShare, (r) => r.paidOut),
      owed: sum((r) => r.hostShare, (r) => !r.paidOut),
    },
  };
}

/** Paid bookings on the given listings, newest stay first. */
export async function paidBookingsFor(supabase: SupabaseClient, propertyIds: number[]) {
  if (propertyIds.length === 0) return [] as PaidBooking[];
  const { data, error } = await supabase
    .from("bookings")
    .select("id, property_id, guest_name, check_in, check_out, total_price, commission_percent, host_paid_at")
    .in("property_id", propertyIds)
    .eq("payment_status", "confirmed")
    .neq("status", "cancelled")
    .order("check_in", { ascending: false });
  if (error) throw error;
  return (data || []) as PaidBooking[];
}
