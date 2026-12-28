import { notFound } from "next/navigation";
import { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowLeft,
  Bath,
  BedDouble,
  Car,
  Check,
  Dumbbell,
  MapPin,
  ShieldCheck,
  Snowflake,
  Tv,
  Users,
  Utensils,
  Waves,
  Wifi,
} from "lucide-react";
import { formatPrice } from "@/lib/utils";
import { createClient } from "@/lib/supabase/server";
import BookLink from "@/components/BookLink";

// Comprehensive type definitions for property-related data
interface PropertyImage {
  url: string;
  alt_text?: string;
  is_primary?: boolean;
}

interface Property {
  id: number;
  title: string;
  description: string;
  price: number;
  location: string;
  address: string;
  city: string;
  state: string;
  zip_code: string;
  guests: number;
  bedrooms: number;
  bathrooms: number;
  available_from?: string;
  airbnb_id?: string;
  images?: PropertyImage[];
  amenities?: string[];
}

/**
 * Reads the listing directly rather than fetching this app's own API over
 * HTTP. The previous version built a URL from NEXT_PUBLIC_APP_URL, which is
 * not set anywhere, so it fell back to http://localhost:3000 — that does not
 * resolve to the app on Vercel, breaking the page in production.
 *
 * Uses the anon client, so it is bound by the public-read RLS policy and can
 * only ever return an active listing.
 */
async function getProperty(id: string): Promise<Property | null> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("properties")
      .select("*")
      .eq("id", id)
      .eq("status", "active")
      .maybeSingle();

    if (error) {
      console.error("Error loading property:", error.message);
      return null;
    }

    return (data as Property) ?? null;
  } catch (error) {
    console.error("Error loading property:", error);
    return null;
  }
}

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const { id } = await params;
  const property = await getProperty(id);

  return {
    title: property ? property.title : "Property Not Found",
    description: property
      ? property.description
      : "Property details not available",
  };
}

// Picks an icon by keyword so free-text amenities still get one
function amenityIcon(name: string) {
  const n = name.toLowerCase();
  if (n.includes("wifi") || n.includes("internet")) return Wifi;
  if (n.includes("pool") || n.includes("beach")) return Waves;
  if (n.includes("gym") || n.includes("fitness")) return Dumbbell;
  if (n.includes("kitchen") || n.includes("cook")) return Utensils;
  if (n.includes("air") || n.includes("aircon")) return Snowflake;
  if (n.includes("parking") || n.includes("car")) return Car;
  if (n.includes("netflix") || n.includes("tv")) return Tv;
  return Check;
}

export default async function PropertyDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const property = await getProperty(id);

  if (!property) return notFound();

  const images = property.images ?? [];
  const primaryImage = images.find((img) => img.is_primary) || images[0];
  const otherImages = images.filter((img) => img !== primaryImage).slice(0, 4);

  const facts = [
    { icon: Users, label: `${property.guests} guests` },
    {
      icon: BedDouble,
      label: `${property.bedrooms} ${property.bedrooms === 1 ? "bedroom" : "bedrooms"}`,
    },
    {
      icon: Bath,
      label: `${property.bathrooms} ${property.bathrooms === 1 ? "bathroom" : "bathrooms"}`,
    },
  ];

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-6xl px-4 pb-20 pt-8 sm:px-6 lg:px-8">
        <Link
          href="/properties"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-700 hover:text-primary-600"
        >
          <ArrowLeft className="h-4 w-4" />
          All stays
        </Link>

        <h1 className="mt-4 font-display text-3xl font-semibold leading-tight text-ink-900 md:text-5xl">
          {property.title}
        </h1>
        <p className="mt-3 inline-flex items-center gap-1.5 text-gray-600">
          <MapPin className="h-4 w-4 text-primary-600" />
          {property.location || `${property.city}, ${property.state}`}
        </p>

        {/* Gallery */}
        <div
          className={`mt-8 grid gap-3 ${
            otherImages.length > 0 ? "md:grid-cols-4 md:grid-rows-2" : ""
          }`}
        >
          {primaryImage ? (
            <div
              className={`relative overflow-hidden rounded-3xl bg-sand-200 ${
                otherImages.length > 0
                  ? "aspect-[4/3] md:col-span-2 md:row-span-2 md:aspect-auto md:min-h-[26rem]"
                  : "aspect-[16/9]"
              }`}
            >
              <Image
                src={primaryImage.url}
                alt={primaryImage.alt_text || property.title}
                fill
                className="object-cover"
                sizes="(max-width: 768px) 100vw, 60vw"
                priority
              />
            </div>
          ) : (
            <div className="flex aspect-[16/9] items-center justify-center rounded-3xl bg-sand-200 text-ink-400">
              Photos coming soon
            </div>
          )}

          {otherImages.map((img, index) => (
            <div
              key={index}
              className="relative hidden aspect-[4/3] overflow-hidden rounded-2xl bg-sand-200 md:block"
            >
              <Image
                src={img.url}
                alt={img.alt_text || property.title}
                fill
                className="object-cover"
                sizes="25vw"
              />
            </div>
          ))}
        </div>

        {/* Details */}
        <div className="mt-10 grid grid-cols-1 gap-10 lg:grid-cols-3">
          <div className="lg:col-span-2">
            <div className="flex flex-wrap gap-3">
              {facts.map((fact) => {
                const Icon = fact.icon;
                return (
                  <span
                    key={fact.label}
                    className="inline-flex items-center gap-2 rounded-full border border-sand-300 bg-white px-4 py-2 text-sm font-medium text-ink-800"
                  >
                    <Icon className="h-4 w-4 text-primary-600" />
                    {fact.label}
                  </span>
                );
              })}
            </div>

            <section className="mt-10">
              <h2 className="font-display text-2xl font-semibold text-ink-900">
                About this place
              </h2>
              <p className="mt-4 whitespace-pre-line text-lg leading-relaxed text-gray-700">
                {property.description}
              </p>
            </section>

            {property.amenities && property.amenities.length > 0 && (
              <section className="mt-10 border-t border-sand-200 pt-10">
                <h2 className="font-display text-2xl font-semibold text-ink-900">
                  What this place offers
                </h2>
                <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
                  {property.amenities.map((amenity, index) => {
                    const Icon = amenityIcon(amenity);
                    return (
                      <div
                        key={index}
                        className="flex items-center gap-3 rounded-2xl bg-white px-4 py-3 text-gray-800 ring-1 ring-sand-200"
                      >
                        <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-ink-50 text-ink-700">
                          <Icon className="h-5 w-5" />
                        </span>
                        {amenity}
                      </div>
                    );
                  })}
                </div>
              </section>
            )}

            <section className="mt-10 border-t border-sand-200 pt-10">
              <h2 className="font-display text-2xl font-semibold text-ink-900">
                Where you&apos;ll be
              </h2>
              <p className="mt-4 text-gray-700">
                {property.address}
                <br />
                {property.city}, {property.state} {property.zip_code}
              </p>
            </section>
          </div>

          <aside className="lg:col-span-1">
            <div className="sticky top-28 rounded-3xl border border-sand-200 bg-white p-6 shadow-lift">
              <p className="text-gray-600">
                <span className="font-display text-3xl font-semibold text-ink-900">
                  {formatPrice(property.price)}
                </span>{" "}
                / night
              </p>

              <dl className="mt-6 divide-y divide-sand-200 rounded-2xl border border-sand-200 text-sm">
                <div className="flex justify-between px-4 py-3">
                  <dt className="text-gray-600">Guests</dt>
                  <dd className="font-semibold text-ink-900">Up to {property.guests}</dd>
                </div>
                <div className="flex justify-between px-4 py-3">
                  <dt className="text-gray-600">Bedrooms</dt>
                  <dd className="font-semibold text-ink-900">{property.bedrooms}</dd>
                </div>
                <div className="flex justify-between px-4 py-3">
                  <dt className="text-gray-600">Bathrooms</dt>
                  <dd className="font-semibold text-ink-900">{property.bathrooms}</dd>
                </div>
                {property.available_from && (
                  <div className="flex justify-between px-4 py-3">
                    <dt className="text-gray-600">Available from</dt>
                    <dd className="font-semibold text-ink-900">
                      {new Date(property.available_from).toLocaleDateString()}
                    </dd>
                  </div>
                )}
              </dl>

              <BookLink
                propertyId={property.id}
                className="btn-primary mt-6 w-full py-3.5 text-base"
              >
                Request to book
              </BookLink>

              <p className="mt-4 flex items-start gap-2 text-sm text-gray-600">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-ink-500" />
                No card needed. You pay the host by bank transfer or e-wallet,
                and they confirm your stay.
              </p>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
