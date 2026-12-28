import Link from "next/link";
import Image from "next/image";
import {
  ArrowRight,
  CalendarCheck,
  Key,
  MapPin,
  Search,
  Users,
  Wallet,
} from "lucide-react";
import PropertyCard, { type ListingSummary } from "@/components/PropertyCard";
import { createClient } from "@/lib/supabase/server";

// Rebuild the page in the background at most every 5 minutes, so new
// listings show up without a redeploy and visitors never wait on the DB.
export const revalidate = 300;

// Used if no listing has a photo yet (one of the seeded listing photos)
const FALLBACK_HERO =
  "https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=1600";

async function getListings(): Promise<ListingSummary[]> {
  try {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("properties")
      .select("id, title, location, city, price, guests, bedrooms, bathrooms, images")
      .eq("status", "active")
      .order("created_at", { ascending: false })
      .limit(24);

    if (error) {
      console.error("Error loading listings:", error.message);
      return [];
    }
    return (data as ListingSummary[]) ?? [];
  } catch (error) {
    console.error("Error loading listings:", error);
    return [];
  }
}

function heroImageFrom(listings: ListingSummary[]): string {
  for (const listing of listings) {
    const img =
      listing.images?.find((i) => i.is_primary) || listing.images?.[0];
    if (img?.url) {
      // Ask Unsplash for a wider crop than the 800px card size
      return img.url.includes("images.unsplash.com")
        ? img.url.replace(/w=\d+/, "w=1600")
        : img.url;
    }
  }
  return FALLBACK_HERO;
}

const steps = [
  {
    icon: CalendarCheck,
    title: "Pick your dates",
    body: "Choose a unit and send a booking request for the nights you want.",
  },
  {
    icon: Wallet,
    title: "Pay the host directly",
    body: "Send payment by bank transfer or e-wallet, then enter your reference number.",
  },
  {
    icon: Key,
    title: "Get confirmed",
    body: "The host checks your payment and confirms your stay. No card needed.",
  },
];

export default async function HomePage() {
  const listings = await getListings();
  const featured = listings.slice(0, 6);
  const heroImage = heroImageFrom(listings);

  // Cities with how many stays each, most first
  const cities = Object.entries(
    listings.reduce<Record<string, number>>((acc, l) => {
      if (l.city) acc[l.city] = (acc[l.city] || 0) + 1;
      return acc;
    }, {})
  )
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);

  return (
    <div className="min-h-screen">
      {/* Hero */}
      <section className="relative isolate overflow-hidden">
        <Image
          src={heroImage}
          alt=""
          fill
          priority
          sizes="100vw"
          className="-z-10 object-cover"
        />
        <div className="absolute inset-0 -z-10 bg-gradient-to-r from-ink-900/90 via-ink-900/65 to-ink-900/20" />
        <div className="absolute inset-x-0 bottom-0 -z-10 h-32 bg-gradient-to-t from-sand-100 to-transparent" />

        <div className="mx-auto max-w-7xl px-4 pb-28 pt-20 sm:px-6 md:pb-36 md:pt-28 lg:px-8">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-4 py-1.5 text-xs font-semibold uppercase tracking-[0.18em] text-primary-200 ring-1 ring-white/20 backdrop-blur">
              <MapPin className="h-3.5 w-3.5" />
              Metro Manila · Pampanga
            </p>
            <h1 className="mt-6 font-display text-5xl font-semibold leading-[1.05] tracking-tight text-white md:text-7xl">
              Feel at home,
              <span className="block italic text-primary-300">
                wherever you land.
              </span>
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-ink-100">
              Cozy, well-kept condos for work trips, staycations and family
              visits. Book straight with your host and pay by bank transfer or
              e-wallet.
            </p>
          </div>

          {/* Search: a plain GET form, so it works before any JS loads */}
          <form
            action="/properties"
            method="get"
            className="mt-10 grid max-w-3xl grid-cols-1 gap-2 rounded-3xl bg-white p-2 shadow-lift md:grid-cols-[1.4fr_1fr_auto]"
          >
            <label className="relative flex items-center rounded-2xl px-4 py-2 hover:bg-sand-50">
              <MapPin className="mr-3 h-5 w-5 shrink-0 text-primary-600" />
              <span className="flex w-full flex-col">
                <span className="text-xs font-semibold text-ink-900">Where</span>
                <input
                  type="text"
                  name="city"
                  placeholder="Mandaluyong, San Fernando..."
                  className="w-full border-0 bg-transparent p-0 text-sm focus:ring-0"
                />
              </span>
            </label>
            <label className="relative flex items-center rounded-2xl px-4 py-2 hover:bg-sand-50 md:border-l md:border-sand-200">
              <Users className="mr-3 h-5 w-5 shrink-0 text-primary-600" />
              <span className="flex w-full flex-col">
                <span className="text-xs font-semibold text-ink-900">Guests</span>
                <select
                  name="guests"
                  defaultValue=""
                  className="w-full border-0 bg-transparent p-0 text-sm focus:ring-0"
                >
                  <option value="">Any number</option>
                  <option value="1">1 guest</option>
                  <option value="2">2 guests</option>
                  <option value="3">3 guests</option>
                  <option value="4">4 guests</option>
                  <option value="5">5+ guests</option>
                </select>
              </span>
            </label>
            <button
              type="submit"
              className="inline-flex items-center justify-center gap-2 rounded-2xl bg-primary-600 px-7 py-4 font-semibold text-white transition-colors hover:bg-primary-700"
            >
              <Search className="h-5 w-5" />
              Search stays
            </button>
          </form>
        </div>
      </section>

      {/* Featured stays */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-10 flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
          <div>
            <p className="eyebrow">Featured stays</p>
            <h2 className="mt-2 font-display text-3xl font-semibold text-ink-900 md:text-4xl">
              Condos ready for your next trip
            </h2>
          </div>
          <Link href="/properties" className="btn-outline self-start md:self-auto">
            See all {listings.length > 0 ? listings.length : ""} stays
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>

        {featured.length > 0 ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {featured.map((property, i) => (
              <PropertyCard key={property.id} property={property} priority={i < 3} />
            ))}
          </div>
        ) : (
          <div className="card p-10 text-center text-gray-600">
            New stays are on the way.{" "}
            <Link href="/properties" className="font-semibold text-primary-600">
              Browse what&apos;s available
            </Link>
          </div>
        )}

        {cities.length > 1 && (
          <div className="mt-12 flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-gray-600">Stay in</span>
            {cities.map(([city, count]) => (
              <Link
                key={city}
                href={`/properties?city=${encodeURIComponent(city)}`}
                className="rounded-full border border-sand-300 bg-white px-4 py-2 text-sm font-medium text-ink-800 transition-colors hover:border-primary-300 hover:bg-primary-50"
              >
                {city}{" "}
                <span className="text-gray-500">({count})</span>
              </Link>
            ))}
          </div>
        )}
      </section>

      {/* How booking works */}
      <section className="bg-white">
        <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="eyebrow">How booking works</p>
            <h2 className="mt-2 font-display text-3xl font-semibold text-ink-900 md:text-4xl">
              Booking direct is simple
            </h2>
            <p className="mt-4 text-lg text-gray-600">
              You deal with the host from start to finish, so questions get
              answered by the person who knows the unit.
            </p>
          </div>

          <ol className="mt-12 grid gap-6 md:grid-cols-3">
            {steps.map((step, i) => {
              const Icon = step.icon;
              return (
                <li
                  key={step.title}
                  className="relative rounded-3xl border border-sand-200 bg-sand-50 p-8"
                >
                  <span className="absolute right-6 top-5 font-display text-5xl font-semibold text-sand-300">
                    {i + 1}
                  </span>
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-ink-800 text-white">
                    <Icon className="h-6 w-6" />
                  </span>
                  <h3 className="mt-6 text-lg font-semibold text-ink-900">
                    {step.title}
                  </h3>
                  <p className="mt-2 leading-relaxed text-gray-600">{step.body}</p>
                </li>
              );
            })}
          </ol>
        </div>
      </section>

      {/* Closing band */}
      <section className="mx-auto max-w-7xl px-4 py-20 sm:px-6 lg:px-8">
        <div className="relative overflow-hidden rounded-[2rem] bg-ink-800 px-8 py-14 md:px-16">
          <div className="absolute -right-24 -top-24 h-72 w-72 rounded-full bg-primary-500/30 blur-3xl" />
          <div className="absolute -bottom-32 left-1/3 h-72 w-72 rounded-full bg-ink-400/30 blur-3xl" />
          <div className="relative flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
            <div className="max-w-xl">
              <h2 className="font-display text-3xl font-semibold text-white md:text-4xl">
                Your next stay is a few taps away
              </h2>
              <p className="mt-3 text-lg text-ink-100">
                See every unit, compare prices per night, and send your request
                in minutes.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link href="/properties" className="btn-primary px-7 py-3.5">
                Browse stays
                <ArrowRight className="h-4 w-4" />
              </Link>
              <Link
                href="/contact"
                className="inline-flex items-center rounded-full border border-white/30 px-7 py-3.5 font-semibold text-white transition-colors hover:bg-white/10"
              >
                Ask a question
              </Link>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
