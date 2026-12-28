import { NextRequest, NextResponse } from "next/server";
import { enforceRateLimit } from "@/lib/rate-limit";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function clean(value: unknown, max: number): string {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

/**
 * Saves a message from the public contact page.
 *
 * Uses the anon client on purpose: the contact_messages table allows inserts
 * from anyone but has no read policy, so this route can store a message and
 * nothing more. The host reads messages in /admin/messages.
 */
export async function POST(request: NextRequest) {
  const limited = await enforceRateLimit(request, "contact", 5, 3600);
  if (limited) return limited;

  let body: Record<string, unknown>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  // Honeypot: real visitors never see or fill this field.
  if (clean(body.website, 200)) {
    return NextResponse.json({ ok: true });
  }

  const firstName = clean(body.firstName, 100);
  const lastName = clean(body.lastName, 100);
  const email = clean(body.email, 254);
  const subject = clean(body.subject, 200);
  const message = clean(body.message, 5000);

  if (!firstName || !email || !message) {
    return NextResponse.json(
      { error: "Please add your first name, email and a message." },
      { status: 400 }
    );
  }

  if (!EMAIL_RE.test(email)) {
    return NextResponse.json(
      { error: "That email address doesn't look right." },
      { status: 400 }
    );
  }

  const supabase = createClient();
  const { error } = await supabase.from("contact_messages").insert({
    first_name: firstName,
    last_name: lastName || null,
    email,
    subject: subject || null,
    message,
  });

  if (error) {
    console.error("Error saving contact message:", error.message);
    return NextResponse.json(
      {
        error:
          "We couldn't send your message just now. Please try again in a few minutes.",
      },
      { status: 500 }
    );
  }

  return NextResponse.json({ ok: true });
}
