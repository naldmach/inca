import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { uploadPropertyImage } from "@/lib/storage";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  columnsFromDraft,
  currentUser,
  detailsFromDraft,
  draftProblem,
  type HostDraft,
} from "@/lib/host-listing";
import { getCommissionPercent, paidBookingsFor, splitBookings } from "@/lib/host-earnings";

// Force dynamic rendering for this route
export const dynamic = "force-dynamic";

/** The signed-in host's own listings and what they've earned. */
export async function GET(request: NextRequest) {
  const decoded = currentUser(request);
  if (!decoded) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const supabase = createAdminClient();
  const { data: listings, error } = await supabase
    .from("properties")
    .select("id, title, city, price, status, images, created_at")
    .eq("user_id", decoded.id)
    .order("created_at", { ascending: false });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  // Earnings are a bonus on this page: if the payout columns aren't there
  // yet, the listings still show.
  let earnings = null;
  try {
    const percent = await getCommissionPercent(supabase);
    const split = splitBookings(
      await paidBookingsFor(supabase, (listings || []).map((l) => l.id)),
      percent
    );
    earnings = split.totals;
  } catch {
    earnings = null;
  }

  return NextResponse.json({ listings: listings || [], earnings });
}

export async function POST(request: NextRequest) {
  const decoded = currentUser(request);
  if (!decoded) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isAdmin = decoded.role === "admin";
  if (!isAdmin) {
    const limited = await enforceRateLimit(request, "host-listing", 5, 86400);
    if (limited) return limited;
  }

  try {
    const formData = await request.formData();
    const raw = formData.get("draft");
    if (typeof raw !== "string") {
      return NextResponse.json({ error: "Missing draft" }, { status: 400 });
    }

    const draft = JSON.parse(raw) as HostDraft;
    const problem = draftProblem(draft);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });

    const supabase = createAdminClient();

    // Anyone with an account can add a listing. The admin approves a host's
    // first listing, because guests pay through the site's own payment
    // methods; once approved, the host's later listings show straight away.
    let approvedHost = false;
    if (!isAdmin) {
      const { data: owner, error: ownerError } = await supabase
        .from("users")
        .select("role, host_approved_at")
        .eq("id", decoded.id)
        .maybeSingle();
      if (ownerError && !/host_approved_at/.test(ownerError.message)) {
        return NextResponse.json({ error: ownerError.message }, { status: 500 });
      }
      approvedHost = Boolean(owner?.host_approved_at);
      // A guest who adds a place becomes a host
      if (owner && owner.role === "guest") {
        await supabase.from("users").update({ role: "host" }).eq("id", decoded.id);
      }
    }

    const photos = formData.getAll("photos") as File[];
    const uploaded = await Promise.all(
      photos.map(async (photo, index) => {
        const { url, path } = await uploadPropertyImage(photo);
        return {
          url,
          path,
          alt_text: `${draft.title.trim()} - Image ${index + 1}`,
          is_primary: index === 0,
        };
      })
    );

    const status = isAdmin
      ? draft.publishNow === true
        ? "active"
        : "draft"
      : approvedHost
        ? "active"
        : "pending";

    const { data: property, error } = await supabase
      .from("properties")
      .insert({
        ...columnsFromDraft(draft),
        images: uploaded,
        status,
        user_id: decoded.id,
        listing_details: detailsFromDraft(draft),
      })
      .select("id, title, status")
      .single();

    if (error) {
      if (error.message.includes("listing_details")) {
        return NextResponse.json(
          {
            error:
              "The listing_details column is missing. Run database/add-listing-details.sql in the Supabase SQL Editor.",
          },
          { status: 500 }
        );
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    if (!isAdmin) {
      // Tell the admin in Messages, so a new listing doesn't go unseen
      const waiting = status === "pending";
      const { error: noteError } = await supabase.from("contact_messages").insert({
        first_name: (decoded.name || "New host").slice(0, 100),
        email: decoded.email,
        subject: waiting ? "New listing to review" : "New listing posted",
        message: (waiting
          ? `${decoded.name || decoded.email} sent in "${draft.title.trim()}" in ${draft.city.trim()}. Open Properties on the admin page to approve it or keep it hidden.`
          : `${decoded.name || decoded.email} added "${draft.title.trim()}" in ${draft.city.trim()}. It's showing to guests already. You can hide it on Properties on the admin page.`
        ).slice(0, 5000),
      });
      if (noteError) console.error("Could not save listing note:", noteError.message);
    }

    return NextResponse.json({ property }, { status: 201 });
  } catch (error) {
    console.error("Listing publish error:", error);
    return NextResponse.json({ error: "Failed to publish listing" }, { status: 500 });
  }
}
