import { NextRequest, NextResponse } from "next/server";
import { requireAdmin } from "@/lib/require-admin";
import { createAdminClient } from "@/lib/supabase/admin";
import { createResetToken } from "@/lib/password-reset";

export const dynamic = "force-dynamic";

/**
 * Makes a one-time link that lets someone set a new password. Admin only.
 * The admin sends the link to the person themselves, since the site has no
 * email service yet.
 */
export async function POST(request: NextRequest) {
  const gate = requireAdmin(request);
  if ("denied" in gate) return gate.denied;

  const body = await request.json().catch(() => ({}));
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  if (!email) {
    return NextResponse.json({ error: "Email is required" }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: user } = await supabase
    .from("users")
    .select("id, name, email, password_hash")
    .eq("email", email)
    .maybeSingle();

  if (!user) {
    return NextResponse.json(
      { error: "No account uses that email." },
      { status: 404 }
    );
  }

  const token = createResetToken(user.id, user.password_hash);
  const link = `${request.nextUrl.origin}/reset-password?token=${encodeURIComponent(token)}`;

  return NextResponse.json({ link, name: user.name, email: user.email });
}
