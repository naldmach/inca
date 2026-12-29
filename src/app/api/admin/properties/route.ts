import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";

export const dynamic = "force-dynamic";

const STATUSES = ["active", "pending", "draft", "inactive"] as const;
type Status = (typeof STATUSES)[number];

/** Every listing, whatever its status, with who sent it in. Admin only. */
export async function GET(request: NextRequest) {
  const gate = requireAdmin(request);
  if ("denied" in gate) return gate.denied;

  const supabase = createAdminClient();
  const { data: properties, error } = await supabase
    .from("properties")
    .select("id, title, location, price, guests, bedrooms, bathrooms, status, images, created_at, user_id")
    .order("created_at", { ascending: false })
    .limit(500);

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const ownerIds = Array.from(
    new Set((properties || []).map((p) => p.user_id).filter((id): id is number => !!id))
  );
  const owners: Record<number, { name: string; email: string; role: string }> = {};
  if (ownerIds.length > 0) {
    const { data: users } = await supabase
      .from("users")
      .select("id, name, email, role")
      .in("id", ownerIds);
    for (const u of users || []) owners[u.id] = { name: u.name, email: u.email, role: u.role };
  }

  return NextResponse.json({
    properties: (properties || []).map((p) => ({
      ...p,
      owner: p.user_id ? owners[p.user_id] || null : null,
    })),
  });
}

/** Approves, hides or shows a listing again. Admin only. */
export async function PATCH(request: NextRequest) {
  const gate = requireAdmin(request);
  if ("denied" in gate) return gate.denied;

  const body = await request.json().catch(() => ({}));
  const id = Number(body.id);
  const status = body.status as Status;

  if (!id || !STATUSES.includes(status)) {
    return NextResponse.json({ error: "A listing id and a valid status are needed" }, { status: 400 });
  }

  const supabase = createAdminClient();

  // Approving a host's first listing lets their later listings show to
  // guests without waiting
  if (status === "active") {
    const { data: listing } = await supabase
      .from("properties")
      .select("status, user_id")
      .eq("id", id)
      .maybeSingle();
    if (listing?.status === "pending" && listing.user_id) {
      const { error: approveError } = await supabase
        .from("users")
        .update({ host_approved_at: new Date().toISOString() })
        .eq("id", listing.user_id)
        .neq("role", "admin")
        .is("host_approved_at", null);
      if (approveError) console.error("Could not mark host approved:", approveError.message);
    }
  }

  const { data, error } = await supabase
    .from("properties")
    .update({ status })
    .eq("id", id)
    .select("id, status")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ property: data });
}
