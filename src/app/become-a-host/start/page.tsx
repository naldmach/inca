"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { Upload, X } from "lucide-react";
import {
  DESCRIPTION_MAX,
  GUEST_FAVOURITE_AMENITIES,
  ListingDraft,
  SAFETY_AMENITIES,
  TITLE_MAX,
  emptyDraft,
} from "@/lib/listing-wizard";
import { CounterRow } from "@/components/host/WizardSteps";

// The landing page hands the typed address over in sessionStorage
const HOST_ADDRESS_KEY = "inca:host-listing-address";

// Short list that fits the condo-style units this site rents out
const PLACE_TYPES = ["Condo", "Apartment", "Studio", "House", "Townhouse"];

const AMENITY_OPTIONS = [...GUEST_FAVOURITE_AMENITIES, "Pool", ...SAFETY_AMENITIES];

// Vercel refuses request bodies over 4.5 MB, so photos are shrunk in the
// browser before upload. A 1600px JPEG is usually 200 to 500 KB.
const MAX_PHOTO_EDGE = 1600;
const MAX_PHOTOS = 8;

async function shrinkPhoto(file: File): Promise<File> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, MAX_PHOTO_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) return file;
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, "image/jpeg", 0.82)
    );
    if (!blob) return file;
    const name = file.name.replace(/\.[^.]+$/, "") + ".jpg";
    return new File([blob], name, { type: "image/jpeg" });
  } catch {
    return file;
  }
}

type Access = "checking" | "admin" | "other";

const inputClass =
  "mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500";
const labelClass = "block text-sm font-medium text-gray-700";

interface PlaceSuggestion {
  label: string;
  street: string;
  city: string;
  province: string;
  latitude: number | null;
  longitude: number | null;
}

export default function AddListingPage() {
  const [draft, setDraft] = useState<ListingDraft>({
    ...emptyDraft,
    privacyType: "entire",
    propertyType: "Condo",
    bathroomsPrivate: 1,
    weekendAdjustment: 0,
    // No map step, so no made-up pin either
    latitude: null,
    longitude: null,
    showPreciseLocation: false,
  });
  const [showNow, setShowNow] = useState(true);
  const [access, setAccess] = useState<Access>("checking");
  const [error, setError] = useState("");
  const [publishing, setPublishing] = useState(false);
  const [preparing, setPreparing] = useState(false);
  const [suggestions, setSuggestions] = useState<PlaceSuggestion[]>([]);
  const [suggestOpen, setSuggestOpen] = useState(false);
  const [activeSuggestion, setActiveSuggestion] = useState(-1);
  const [addressQuery, setAddressQuery] = useState("");
  const suggestRequest = useRef(0);
  const router = useRouter();

  // Look up addresses a moment after the host stops typing
  useEffect(() => {
    const q = addressQuery.trim();
    if (q.length < 3) {
      setSuggestions([]);
      return;
    }
    const requestId = ++suggestRequest.current;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/places?q=${encodeURIComponent(q)}`);
        if (!response.ok) return;
        const data = await response.json();
        if (requestId !== suggestRequest.current) return;
        setSuggestions(Array.isArray(data.suggestions) ? data.suggestions : []);
        setActiveSuggestion(-1);
      } catch {
        // Typing the address by hand still works
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [addressQuery]);

  const pickSuggestion = (s: PlaceSuggestion) => {
    setDraft((prev) => ({
      ...prev,
      street: s.street,
      city: s.city || prev.city,
      province: s.province || prev.province,
      latitude: s.latitude,
      longitude: s.longitude,
    }));
    setSuggestions([]);
    setSuggestOpen(false);
    setAddressQuery("");
  };

  const onStreetKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!suggestOpen || suggestions.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveSuggestion((i) => (i + 1) % suggestions.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveSuggestion((i) => (i <= 0 ? suggestions.length - 1 : i - 1));
    } else if (e.key === "Enter" && activeSuggestion >= 0) {
      e.preventDefault();
      pickSuggestion(suggestions[activeSuggestion]);
    } else if (e.key === "Escape") {
      setSuggestOpen(false);
    }
  };

  useEffect(() => {
    try {
      const stored = sessionStorage.getItem(HOST_ADDRESS_KEY);
      if (stored) setDraft((prev) => ({ ...prev, street: stored }));
    } catch {
      // sessionStorage can be unavailable in private browsing
    }

    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((me) => setAccess(me?.user?.role === "admin" ? "admin" : "other"))
      .catch(() => setAccess("other"));
  }, []);

  const set = <K extends keyof ListingDraft>(key: K, value: ListingDraft[K]) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
    setError("");
  };

  const addPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (files.length === 0) return;
    setPreparing(true);
    const room = MAX_PHOTOS - draft.photos.length;
    const shrunk = await Promise.all(files.slice(0, room).map(shrinkPhoto));
    setPreparing(false);
    setDraft((prev) => ({ ...prev, photos: [...prev.photos, ...shrunk] }));
    setError(
      files.length > room
        ? `You can add up to ${MAX_PHOTOS} photos here.`
        : ""
    );
  };

  const toggleAmenity = (name: string) => {
    set(
      "amenities",
      draft.amenities.includes(name)
        ? draft.amenities.filter((a) => a !== name)
        : [...draft.amenities, name]
    );
  };

  const problem = (): string | null => {
    if (!draft.title.trim()) return "Give your place a name";
    if (!draft.street.trim()) return "Enter the building or street address";
    if (!draft.city.trim()) return "Enter the city";
    if (!draft.province.trim()) return "Enter the province";
    if (draft.guests < 1) return "Add at least one guest";
    if (!(draft.basePrice > 0)) return "Set a price per night";
    if (draft.photos.length < 1) return "Add at least one photo";
    return null;
  };

  const publish = async (e: React.FormEvent) => {
    e.preventDefault();
    const issue = problem();
    if (issue) {
      setError(issue);
      return;
    }

    setPublishing(true);
    setError("");

    try {
      const form = new FormData();
      form.append(
        "draft",
        JSON.stringify({ ...draft, photos: undefined, publishNow: showNow })
      );
      draft.photos.forEach((photo) => form.append("photos", photo));

      const response = await fetch("/api/host/listings", {
        method: "POST",
        body: form,
      });

      if (response.status === 413) {
        setError("Those photos are too large together. Remove one or two and try again.");
        return;
      }

      const data = await response.json().catch(() => ({}));

      if (response.status === 401 || response.status === 403) {
        setAccess("other");
        setError("Log in with the InCA Homes admin account to add a listing.");
        return;
      }

      if (!response.ok) {
        setError(data.error || "Could not save your listing");
        return;
      }

      try {
        sessionStorage.removeItem(HOST_ADDRESS_KEY);
      } catch {
        // ignore
      }

      router.push("/admin/properties");
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="bg-white">
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="text-3xl font-bold text-gray-900">Add your place</h1>
        <p className="mt-2 text-gray-600">
          One page. Only the name, address, price and one photo are needed.
        </p>

        {access === "other" && (
          <div className="mt-6 rounded-xl border border-gray-200 bg-gray-50 p-5 text-sm text-gray-700">
            Listings are added by the InCA Homes team.{" "}
            <Link href="/login" className="font-medium text-primary-600 underline">
              Log in with the admin account
            </Link>{" "}
            to add one, or{" "}
            <Link href="/contact" className="font-medium text-primary-600 underline">
              send us a message
            </Link>{" "}
            about your place.
          </div>
        )}

        <form onSubmit={publish} noValidate className="mt-8 space-y-10">
          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-gray-900">1. Your place</h2>

            <div>
              <label htmlFor="title" className={labelClass}>
                Listing name
              </label>
              <input
                id="title"
                type="text"
                maxLength={TITLE_MAX}
                value={draft.title}
                onChange={(e) => set("title", e.target.value)}
                placeholder="Cozy studio near Rockwell"
                className={inputClass}
              />
            </div>

            <div>
              <label htmlFor="propertyType" className={labelClass}>
                Type of place
              </label>
              <select
                id="propertyType"
                value={draft.propertyType}
                onChange={(e) => set("propertyType", e.target.value)}
                className={inputClass}
              >
                {PLACE_TYPES.map((type) => (
                  <option key={type}>{type}</option>
                ))}
              </select>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="relative">
                <label htmlFor="street" className={labelClass}>
                  Building or street address
                </label>
                <input
                  id="street"
                  type="text"
                  role="combobox"
                  aria-expanded={suggestOpen && suggestions.length > 0}
                  aria-controls="street-suggestions"
                  aria-autocomplete="list"
                  aria-activedescendant={
                    activeSuggestion >= 0 ? `street-option-${activeSuggestion}` : undefined
                  }
                  value={draft.street}
                  onChange={(e) => {
                    const value = e.target.value;
                    // A typed change means the earlier pick's pin may no longer fit
                    setDraft((prev) => ({ ...prev, street: value, latitude: null, longitude: null }));
                    setAddressQuery(value);
                    setSuggestOpen(true);
                  }}
                  onKeyDown={onStreetKeyDown}
                  onFocus={() => setSuggestOpen(true)}
                  onBlur={() => setTimeout(() => setSuggestOpen(false), 150)}
                  placeholder="Start typing, then pick from the list"
                  autoComplete="off"
                  className={inputClass}
                />
                {suggestOpen && suggestions.length > 0 && (
                  <ul
                    id="street-suggestions"
                    role="listbox"
                    className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg sm:w-[calc(200%+1rem)]"
                  >
                    {suggestions.map((s, i) => (
                      <li
                        key={s.label}
                        id={`street-option-${i}`}
                        role="option"
                        aria-selected={i === activeSuggestion}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          pickSuggestion(s);
                        }}
                        className={`cursor-pointer px-3 py-2 text-sm text-gray-800 ${
                          i === activeSuggestion ? "bg-primary-50" : "hover:bg-gray-50"
                        }`}
                      >
                        {s.label}
                      </li>
                    ))}
                    <li className="px-3 pt-1 text-xs text-gray-400" aria-hidden="true">
                      Suggestions from OpenStreetMap
                    </li>
                  </ul>
                )}
              </div>
              <div>
                <label htmlFor="unit" className={labelClass}>
                  Unit or floor (optional)
                </label>
                <input
                  id="unit"
                  type="text"
                  value={draft.unit}
                  onChange={(e) => set("unit", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="city" className={labelClass}>
                  City
                </label>
                <input
                  id="city"
                  type="text"
                  value={draft.city}
                  onChange={(e) => set("city", e.target.value)}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="province" className={labelClass}>
                  Province
                </label>
                <input
                  id="province"
                  type="text"
                  value={draft.province}
                  onChange={(e) => set("province", e.target.value)}
                  placeholder="Metro Manila"
                  className={inputClass}
                />
              </div>
            </div>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900">2. Room for</h2>
            <CounterRow
              label="Guests"
              value={draft.guests}
              onChange={(v) => set("guests", v)}
              min={1}
            />
            <CounterRow
              label="Bedrooms"
              value={draft.bedrooms}
              onChange={(v) => set("bedrooms", v)}
            />
            <CounterRow
              label="Beds"
              value={draft.beds}
              onChange={(v) => set("beds", v)}
              min={1}
            />
            <CounterRow
              label="Bathrooms"
              value={draft.bathroomsPrivate}
              onChange={(v) => set("bathroomsPrivate", v)}
              min={1}
            />
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900">3. Photos</h2>
            <p className="mt-1 text-sm text-gray-600">
              Add at least one. Five or more helps guests decide.
            </p>
            <label className="mt-3 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 py-8 transition-colors duration-200 hover:border-primary-500">
              <Upload className="h-8 w-8 text-gray-500" />
              <span className="mt-3 rounded-lg bg-white px-4 py-2 text-sm font-medium text-gray-900 shadow-sm">
                {preparing ? "Preparing photos..." : "Add photos"}
              </span>
              <span className="mt-2 text-xs text-gray-600">
                {draft.photos.length} of {MAX_PHOTOS} added. The first one is the cover.
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={addPhotos}
                disabled={preparing || draft.photos.length >= MAX_PHOTOS}
                className="sr-only"
              />
            </label>

            {draft.photos.length > 0 && (
              <ul className="mt-4 grid grid-cols-3 gap-3 sm:grid-cols-4">
                {draft.photos.map((photo, index) => (
                  <li
                    key={`${photo.name}-${index}`}
                    className="relative overflow-hidden rounded-lg border border-gray-200"
                  >
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={URL.createObjectURL(photo)}
                      alt={`Listing photo ${index + 1}`}
                      className="aspect-square w-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={() =>
                        set(
                          "photos",
                          draft.photos.filter((_, i) => i !== index)
                        )
                      }
                      aria-label={`Remove photo ${index + 1}`}
                      className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-white/90 text-gray-700 shadow-sm hover:bg-white"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="space-y-4">
            <h2 className="text-sm font-semibold text-gray-900">4. Details</h2>

            <div>
              <label htmlFor="description" className={labelClass}>
                Description (optional)
              </label>
              <textarea
                id="description"
                rows={4}
                maxLength={DESCRIPTION_MAX}
                value={draft.description}
                onChange={(e) => set("description", e.target.value)}
                placeholder="What guests will like about staying here"
                className={inputClass}
              />
            </div>

            <fieldset>
              <legend className={labelClass}>What it has (optional)</legend>
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {AMENITY_OPTIONS.map((name) => (
                  <label key={name} className="flex items-center gap-2 text-sm text-gray-900">
                    <input
                      type="checkbox"
                      checked={draft.amenities.includes(name)}
                      onChange={() => toggleAmenity(name)}
                      className="h-4 w-4 accent-primary-600"
                    />
                    {name}
                  </label>
                ))}
              </div>
            </fieldset>
          </section>

          <section>
            <h2 className="text-sm font-semibold text-gray-900">5. Price</h2>
            <label htmlFor="basePrice" className={`mt-3 ${labelClass}`}>
              Price per night (₱)
            </label>
            <input
              id="basePrice"
              type="number"
              min={1}
              value={draft.basePrice || ""}
              onChange={(e) => set("basePrice", Number(e.target.value))}
              className={inputClass}
            />
            <p className="mt-2 text-sm text-gray-600">
              Guests pay with the bank and e-wallet methods set up under
              Payment methods on the admin page.
            </p>
          </section>

          <label className="flex items-start gap-3 rounded-xl border border-gray-200 p-4">
            <input
              type="checkbox"
              checked={showNow}
              onChange={(e) => setShowNow(e.target.checked)}
              className="mt-0.5 h-4 w-4 accent-primary-600"
            />
            <span className="text-sm text-gray-900">
              Show it to guests now
              <span className="block text-gray-600">
                Untick to save it as a draft that guests can&apos;t see.
              </span>
            </span>
          </label>

          {error && (
            <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={publishing || preparing || access !== "admin"}
            className="w-full rounded-lg bg-primary-600 px-6 py-3 font-medium text-white transition-colors duration-200 hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {publishing ? "Saving..." : "Save listing"}
          </button>
        </form>
      </div>
    </div>
  );
}
