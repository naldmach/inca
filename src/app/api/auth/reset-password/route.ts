import { NextRequest, NextResponse } from "next/server";
import { hashPassword } from "@/lib/auth";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import {
  MIN_PASSWORD_LENGTH,
  fingerprintMatches,
  readResetToken,
} from "@/lib/password-reset";

export const dynamic = "force-dynamic";

const EXPIRED =
  "This reset link has expired or was already used. Ask for a new one from the Forgot password page.";

/** Sets a new password from a one-time reset link. */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "reset-password", 10, 3600);
  if (limited) return limited;

  const body = await request.json().catch(() => ({}));
  const token = typeof body.token === "string" ? body.token : "";
  const password = typeof body.password === "string" ? body.password : "";

  const claims = token ? readResetToken(token) : null;
  if (!claims) {
    return NextResponse.json({ error: EXPIRED }, { status: 400 });
  }

  if (password.length < MIN_PASSWORD_LENGTH) {
    return NextResponse.json(
      { error: `Password must be at least ${MIN_PASSWORD_LENGTH} characters` },
      { status: 400 }
    );
  }

  const supabase = createAdminClient();
  const { data: user } = await supabase
    .from("users")
    .select("id, password_hash")
    .eq("id", claims.userId)
    .maybeSingle();

  if (!user || !fingerprintMatches(user.password_hash, claims.fp)) {
    return NextResponse.json({ error: EXPIRED }, { status: 400 });
  }

  const { error } = await supabase
    .from("users")
    .update({ password_hash: await hashPassword(password) })
    .eq("id", user.id);

  if (error) {
    console.error("Could not save new password:", error.message);
    return NextResponse.json(
      { error: "We couldn't save your new password. Please try again." },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
