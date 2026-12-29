import type { NextRequest } from "next/server";
import { verifyToken } from "./auth";
import { toListingDetails, type ListingDraft } from "./listing-wizard";

export type HostDraft = ListingDraft & { publishNow?: boolean };

/** The signed-in user, or null. */
export function currentUser(request: NextRequest) {
  const token = request.cookies.get("auth-token")?.value;
  return token ? verifyToken(token) : null;
}

/** Checks the fields the one-page form needs. Returns a message or null. */
export function draftProblem(draft: Partial<HostDraft>): string | null {
  if (!draft.title?.trim()) return "Title is required";
  if (!draft.street?.trim() || !draft.city?.trim()) return "Street address and city are required";
  if (!(Number(draft.basePrice) > 0)) return "Set a price per night";
  if (!(Number(draft.guests) >= 1)) return "Add at least one guest";
  return null;
}

/** The properties columns that come from the form. */
export function columnsFromDraft(draft: HostDraft) {
  const address = [draft.unit, draft.building, draft.street].filter(Boolean).join(", ");
  const bathrooms =
    Number(draft.bathroomsPrivate || 0) +
    Number(draft.bathroomsDedicated || 0) +
    Number(draft.bathroomsShared || 0);

  return {
    title: draft.title.trim(),
    description: draft.description?.trim() || "",
    location: [draft.city, draft.province, "Philippines"].filter(Boolean).join(", "),
    address,
    city: draft.city.trim(),
    state: draft.province?.trim() || "",
    zip_code: draft.zipCode?.trim() || "",
    price: draft.basePrice,
    guests: draft.guests,
    bedrooms: draft.bedrooms,
    bathrooms: bathrooms || 1,
    amenities: draft.amenities || [],
  };
}

// The listing_details keys the one-page form controls. On an edit only these
// change, so anything set some other way (such as by the old wizard) stays.
const FORM_DETAIL_KEYS = [
  "property_type",
  "latitude",
  "longitude",
  "beds",
  "bathrooms_private",
  "unit",
] as const;

export function detailsFromDraft(draft: HostDraft, existing?: Record<string, unknown> | null) {
  const all = toListingDetails(draft) as Record<string, unknown>;
  if (!existing) return all;
  const merged: Record<string, unknown> = { ...existing };
  for (const key of FORM_DETAIL_KEYS) merged[key] = all[key];
  return merged;
}

export interface StoredImage {
  url: string;
  path?: string;
  alt_text?: string;
  is_primary?: boolean;
}
