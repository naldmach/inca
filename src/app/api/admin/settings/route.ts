import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { COMMISSION_KEY, getCommissionPercent } from "@/lib/host-earnings";

export const dynamic = "force-dynamic";

const MISSING =
  "The site_settings table is missing. Run database/add-host-payouts.sql in the Supabase SQL Editor.";

/** The percentage the admin keeps from each paid booking. Admin only. */
export async function GET(request: NextRequest) {
  const gate = requireAdmin(request);
  if ("denied" in gate) return gate.denied;
  const supabase = createAdminClient();
  return NextResponse.json({ commissionPercent: await getCommissionPercent(supabase) });
}

export async function PUT(request: NextRequest) {
  const gate = requireAdmin(request);
  if ("denied" in gate) return gate.denied;

  const body = await request.json().catch(() => ({}));
  const percent = Number(body.commissionPercent);
  if (!Number.isFinite(percent) || percent < 0 || percent > 100) {
    return NextResponse.json({ error: "Enter a percentage from 0 to 100" }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { error } = await supabase
    .from("site_settings")
    .upsert({ key: COMMISSION_KEY, value: Math.round(percent * 100) / 100, updated_at: new Date().toISOString() });
  if (error) {
    return NextResponse.json(
      { error: /site_settings/.test(error.message) ? MISSING : error.message },
      { status: 500 }
    );
  }
  return NextResponse.json({ commissionPercent: Math.round(percent * 100) / 100 });
}
