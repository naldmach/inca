import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createAdminClient } from "@/lib/supabase/admin";
import { RESET_REQUEST_SUBJECT } from "@/lib/password-reset";

export const dynamic = "force-dynamic";

/**
 * Records a forgotten-password request for the InCA Homes team.
 *
 * The site has no email service yet, so nothing is mailed from here. The
 * request shows up in /admin/messages, where the admin makes a one-time reset
 * link and sends it to the person. The answer is the same whether or not the
 * email has an account, so this page can't be used to find out who does.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "forgot-password", 5, 3600);
  if (limited) return limited;

  const body = await request.json().catch(() => ({}));
  const email =
    typeof body.email === "string" ? body.email.trim().toLowerCase().slice(0, 254) : "";

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email address" }, { status: 400 });
  }

  const supabase = createAdminClient();
  const { data: user } = await supabase
    .from("users")
    .select("id, name, email")
    .eq("email", email)
    .maybeSingle();

  if (user) {
    // One open request per person is enough
    const since = new Date(Date.now() - 24 * 3600 * 1000).toISOString();
    const { data: open } = await supabase
      .from("contact_messages")
      .select("id")
      .eq("email", user.email)
      .eq("subject", RESET_REQUEST_SUBJECT)
      .eq("status", "new")
      .gte("created_at", since)
      .limit(1);

    if (!open || open.length === 0) {
      const { error } = await supabase.from("contact_messages").insert({
        first_name: (user.name || "Account holder").slice(0, 100),
        email: user.email,
        subject: RESET_REQUEST_SUBJECT,
        message:
          "Asked for a new password from the Forgot password page. Use Make reset link below to send them one.",
      });
      if (error) {
        console.error("Could not save reset request:", error.message);
        return NextResponse.json(
          { error: "We couldn't send your request just now. Please try again in a few minutes." },
          { status: 500 }
        );
      }
    }
  }

  return NextResponse.json({ ok: true });
}
