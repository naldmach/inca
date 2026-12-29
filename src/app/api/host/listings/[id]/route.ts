import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { PROPERTY_IMAGE_BUCKET, uploadPropertyImage } from "@/lib/storage";
import { enforceRateLimit } from "@/lib/rate-limit";
import {
  columnsFromDraft,
  currentUser,
  detailsFromDraft,
  draftProblem,
  type HostDraft,
  type StoredImage,
} from "@/lib/host-listing";

export const dynamic = "force-dynamic";

const MAX_PHOTOS = 8;

type Params = { params: Promise<{ id: string }> };

/** Loads a listing its owner (or the admin) may change. */
async function ownListing(request: NextRequest, params: Params["params"]) {
  const decoded = currentUser(request);
  if (!decoded) {
    return { fail: NextResponse.json({ error: "Unauthorized" }, { status: 401 }) } as const;
  }
  const id = Number((await params).id);
  if (!id) return { fail: NextResponse.json({ error: "Unknown listing" }, { status: 400 }) } as const;

  const supabase = createAdminClient();
  const { data: listing, error } = await supabase
    .from("properties")
    .select("*")
    .eq("id", id)
    .maybeSingle();
  if (error) return { fail: NextResponse.json({ error: error.message }, { status: 500 }) } as const;
  if (!listing || (listing.user_id !== decoded.id && decoded.role !== "admin")) {
    return { fail: NextResponse.json({ error: "Listing not found" }, { status: 404 }) } as const;
  }
  return { decoded, supabase, listing } as const;
}

export async function GET(request: NextRequest, { params }: Params) {
  const own = await ownListing(request, params);
  if ("fail" in own) return own.fail;
  return NextResponse.json({ listing: own.listing });
}

/** Saves changes to a listing. Its status stays as it was. */
export async function PUT(request: NextRequest, { params }: Params) {
  const own = await ownListing(request, params);
  if ("fail" in own) return own.fail;
  const { decoded, supabase, listing } = own;

  if (decoded.role !== "admin") {
    const limited = await enforceRateLimit(request, "host-listing-edit", 60, 3600);
    if (limited) return limited;
  }

  try {
    const formData = await request.formData();
    const raw = formData.get("draft");
    const keepRaw = formData.get("keep");
    if (typeof raw !== "string") {
      return NextResponse.json({ error: "Missing draft" }, { status: 400 });
    }
    const draft = JSON.parse(raw) as HostDraft;
    const problem = draftProblem(draft);
    if (problem) return NextResponse.json({ error: problem }, { status: 400 });

    // Only photos already on this listing can be kept, in the order given
    const current: StoredImage[] = Array.isArray(listing.images) ? listing.images : [];
    const keepUrls: string[] = typeof keepRaw === "string" ? JSON.parse(keepRaw) : [];
    const kept = keepUrls
      .map((url) => current.find((img) => img.url === url))
      .filter((img): img is StoredImage => Boolean(img));

    const photos = (formData.getAll("photos") as File[]).slice(0, Math.max(0, MAX_PHOTOS - kept.length));
    if (kept.length + photos.length < 1) {
      return NextResponse.json({ error: "Add at least one photo" }, { status: 400 });
    }

    const uploaded = await Promise.all(
      photos.map(async (photo) => {
        const { url, path } = await uploadPropertyImage(photo);
        return { url, path };
      })
    );
    const title = draft.title.trim();
    const images = [...kept, ...uploaded].map((img, index) => ({
      ...img,
      alt_text: `${title} - Image ${index + 1}`,
      is_primary: index === 0,
    }));

    const { data: saved, error } = await supabase
      .from("properties")
      .update({
        ...columnsFromDraft(draft),
        images,
        listing_details: detailsFromDraft(draft, listing.listing_details),
        updated_at: new Date().toISOString(),
      })
      .eq("id", listing.id)
      .select("id, title, status")
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    // Photos taken off the listing are removed from storage too
    const removed = current
      .filter((img) => !kept.includes(img) && img.path)
      .map((img) => img.path as string);
    if (removed.length) {
      const { error: rmError } = await supabase.storage.from(PROPERTY_IMAGE_BUCKET).remove(removed);
      if (rmError) console.error("Could not remove old photos:", rmError.message);
    }

    return NextResponse.json({ property: saved });
  } catch (error) {
    console.error("Listing edit error:", error);
    return NextResponse.json({ error: "Could not save your changes" }, { status: 500 });
  }
}

/**
 * Deletes a listing. One with bookings is hidden from guests instead, so the
 * booking and payment records stay whole.
 */
export async function DELETE(request: NextRequest, { params }: Params) {
  const own = await ownListing(request, params);
  if ("fail" in own) return own.fail;
  const { supabase, listing } = own;

  const { count, error: countError } = await supabase
    .from("bookings")
    .select("id", { count: "exact", head: true })
    .eq("property_id", listing.id);
  if (countError) return NextResponse.json({ error: countError.message }, { status: 500 });

  if (count && count > 0) {
    const { error } = await supabase
      .from("properties")
      .update({ status: "inactive", updated_at: new Date().toISOString() })
      .eq("id", listing.id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ hidden: true });
  }

  // Page-view records point at the listing too
  await supabase.from("analytics").delete().eq("property_id", listing.id);
  const { error } = await supabase.from("properties").delete().eq("id", listing.id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const paths = (Array.isArray(listing.images) ? (listing.images as StoredImage[]) : [])
    .map((img) => img.path)
    .filter((p): p is string => Boolean(p));
  if (paths.length) {
    const { error: rmError } = await supabase.storage.from(PROPERTY_IMAGE_BUCKET).remove(paths);
    if (rmError) console.error("Could not remove photos:", rmError.message);
  }

  return NextResponse.json({ deleted: true });
}
