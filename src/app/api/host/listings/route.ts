import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { verifyToken } from "@/lib/auth";
import { uploadPropertyImage } from "@/lib/storage";
import { toListingDetails, type ListingDraft } from "@/lib/listing-wizard";
import { enforceRateLimit } from "@/lib/rate-limit";

// Force dynamic rendering for this route
export const dynamic = "force-dynamic";

export async function POST(request: NextRequest) {
  const token = request.cookies.get("auth-token")?.value;
  if (!token) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const decoded = verifyToken(token);
  if (!decoded) {
    return NextResponse.json({ error: "Invalid token" }, { status: 401 });
  }

  // Anyone with an account can send a listing in. Only the admin's listings
  // can go straight to guests; everyone else's wait as "pending" until the
  // admin approves them on /admin/properties, because guests pay through the
  // site's own payment methods.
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

    const draft = JSON.parse(raw) as ListingDraft & { publishNow?: boolean };

    if (!draft.title?.trim()) {
      return NextResponse.json({ error: "Title is required" }, { status: 400 });
    }
    if (!draft.street?.trim() || !draft.city?.trim()) {
      return NextResponse.json(
        { error: "Street address and city are required" },
        { status: 400 }
      );
    }

    const photos = formData.getAll("photos") as File[];

    const uploaded = await Promise.all(
      photos.map(async (photo, index) => {
        const { url, path } = await uploadPropertyImage(photo);
        return {
          url,
          path,
          alt_text: `${draft.title} - Image ${index + 1}`,
          is_primary: index === 0,
        };
      })
    );

    const address = [draft.unit, draft.building, draft.street]
      .filter(Boolean)
      .join(", ");

    const bathrooms =
      Number(draft.bathroomsPrivate || 0) +
      Number(draft.bathroomsDedicated || 0) +
      Number(draft.bathroomsShared || 0);

    const supabase = createAdminClient();
    const { data: property, error } = await supabase
      .from("properties")
      .insert({
        title: draft.title.trim(),
        description: draft.description?.trim() || "",
        location: [draft.city, draft.province, "Philippines"]
          .filter(Boolean)
          .join(", "),
        address,
        city: draft.city.trim(),
        state: draft.province?.trim() || "",
        zip_code: draft.zipCode?.trim() || "",
        price: draft.basePrice,
        guests: draft.guests,
        bedrooms: draft.bedrooms,
        bathrooms: bathrooms || 1,
        amenities: draft.amenities || [],
        images: uploaded,
        // The one-page form can show the listing to guests straight away
        status: isAdmin ? (draft.publishNow === true ? "active" : "draft") : "pending",
        user_id: decoded.id,
        listing_details: toListingDetails(draft),
      })
      .select("id, title, status")
      .single();

    if (error) {
      // The listing_details column ships in database/add-listing-details.sql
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
      // Tell the admin in Messages so a new listing doesn't sit unseen
      const { error: noteError } = await supabase.from("contact_messages").insert({
        first_name: (decoded.name || "New host").slice(0, 100),
        email: decoded.email,
        subject: "New listing to review",
        message: `${decoded.name || decoded.email} sent in "${draft.title.trim()}" in ${draft.city.trim()}. Open Properties on the admin page to approve it or keep it hidden.`.slice(0, 5000),
      });
      if (noteError) console.error("Could not save review note:", noteError.message);
    }

    return NextResponse.json({ property }, { status: 201 });
  } catch (error) {
    console.error("Listing publish error:", error);
    return NextResponse.json(
      { error: "Failed to publish listing" },
      { status: 500 }
    );
  }
}
