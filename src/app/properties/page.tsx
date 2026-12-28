"use client";

import { useState, useEffect, useCallback } from "react";
import { CalendarDays, MapPin, Users, SlidersHorizontal, X } from "lucide-react";
import { addDays, localToday, nightsBetween, shortDate, validStay } from "@/lib/dates";
import PropertyCard, { type ListingSummary } from "@/components/PropertyCard";

type Filters = {
  city: string;
  minPrice: string;
  maxPrice: string;
  guests: string;
  checkIn: string;
  checkOut: string;
};

const emptyFilters: Filters = {
  city: "",
  minPrice: "",
  maxPrice: "",
  guests: "",
  checkIn: "",
  checkOut: "",
};

export default function PropertiesPage() {
  const [properties, setProperties] = useState<ListingSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState<Filters>(emptyFilters);
  // Wait until the URL has been read, so a search from the home page
  // doesn't first load every listing and then flash to the filtered set.
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setFilters({
      city: params.get("city") || "",
      minPrice: params.get("minPrice") || "",
      maxPrice: params.get("maxPrice") || "",
      guests: params.get("guests") || "",
      checkIn: params.get("checkIn") || "",
      checkOut: params.get("checkOut") || "",
    });
    setReady(true);
  }, []);

  const today = localToday();
  const hasStay = validStay(filters.checkIn, filters.checkOut, today);
  const nights = hasStay ? nightsBetween(filters.checkIn, filters.checkOut) : 0;

  // Carry the stay through to the listing and booking pages
  const cardQuery = hasStay
    ? new URLSearchParams({
        checkIn: filters.checkIn,
        checkOut: filters.checkOut,
        ...(filters.guests ? { guests: filters.guests } : {}),
      }).toString()
    : filters.guests
    ? new URLSearchParams({ guests: filters.guests }).toString()
    : "";

  const fetchProperties = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const params = new URLSearchParams();
      if (filters.city) params.append("city", filters.city);
      if (filters.minPrice) params.append("minPrice", filters.minPrice);
      if (filters.maxPrice) params.append("maxPrice", filters.maxPrice);
      if (filters.guests) params.append("guests", filters.guests);
      if (hasStay) {
        params.append("checkIn", filters.checkIn);
        params.append("checkOut", filters.checkOut);
      }

      const response = await fetch(`/api/properties?${params.toString()}`);
      if (response.ok) {
        const data = await response.json();
        setProperties(data.properties || []);
      } else {
        const errorData = await response.json().catch(() => ({}));
        console.error("Error loading properties:", errorData.error);
        setError("We couldn't load the stays just now.");
      }
    } catch (err) {
      console.error("Error fetching properties:", err);
      setError("Network error. Please check your connection.");
    } finally {
      setLoading(false);
    }
  }, [filters, hasStay]);

  useEffect(() => {
    if (ready) fetchProperties();
  }, [ready, fetchProperties]);

  const handleFilterChange = (key: keyof Filters, value: string) => {
    setFilters((prev) => ({ ...prev, [key]: value }));
  };

  const hasFilters = Object.values(filters).some(Boolean);

  const fieldClass =
    "w-full rounded-xl border border-sand-300 bg-white py-3 text-sm focus:border-primary-400 focus:ring-2 focus:ring-primary-200";

  return (
    <div className="min-h-screen">
      {/* Header */}
      <div className="border-b border-sand-200 bg-gradient-to-b from-white to-sand-100">
        <div className="mx-auto max-w-7xl px-4 pb-8 pt-12 sm:px-6 lg:px-8">
          <p className="eyebrow">All stays</p>
          <h1 className="mt-2 font-display text-4xl font-semibold text-ink-900 md:text-5xl">
            Find your perfect stay
          </h1>
          <p className="mt-3 max-w-2xl text-lg text-gray-600">
            Every unit is booked straight with the host. Filter by city, dates,
            group size or budget.
          </p>

          {/* Filters */}
          <div className="mt-8 rounded-3xl border border-sand-200 bg-white p-3 shadow-card">
            <div className="grid grid-cols-1 gap-3 md:grid-cols-3 lg:grid-cols-[1.3fr_1fr_1fr_1fr_0.8fr_0.8fr_auto]">
              <div className="relative">
                <MapPin className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-primary-600" />
                <input
                  type="text"
                  placeholder="Where are you going?"
                  value={filters.city}
                  onChange={(e) => handleFilterChange("city", e.target.value)}
                  className={`${fieldClass} pl-10 pr-4`}
                />
              </div>

              <div className="relative">
                <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-primary-600" />
                <input
                  type="date"
                  aria-label="Check in"
                  min={today}
                  value={filters.checkIn}
                  onChange={(e) => {
                    const value = e.target.value;
                    setFilters((prev) => ({
                      ...prev,
                      checkIn: value,
                      checkOut:
                        value &&
                        (!prev.checkOut || nightsBetween(value, prev.checkOut) < 1)
                          ? addDays(value, 1)
                          : prev.checkOut,
                    }));
                  }}
                  className={`${fieldClass} pl-10 pr-3`}
                />
              </div>

              <div className="relative">
                <CalendarDays className="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-primary-600" />
                <input
                  type="date"
                  aria-label="Check out"
                  min={filters.checkIn ? addDays(filters.checkIn, 1) : addDays(today, 1)}
                  value={filters.checkOut}
                  onChange={(e) => handleFilterChange("checkOut", e.target.value)}
                  className={`${fieldClass} pl-10 pr-3`}
                />
              </div>

              <div className="relative">
                <Users className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-primary-600" />
                <select
                  value={filters.guests}
                  onChange={(e) => handleFilterChange("guests", e.target.value)}
                  className={`${fieldClass} pl-10 pr-8`}
                >
                  <option value="">Any number of guests</option>
                  <option value="1">1 guest</option>
                  <option value="2">2 guests</option>
                  <option value="3">3 guests</option>
                  <option value="4">4 guests</option>
                  <option value="5">5+ guests</option>
                </select>
              </div>

              <input
                type="number"
                inputMode="numeric"
                placeholder="Min ₱ / night"
                value={filters.minPrice}
                onChange={(e) => handleFilterChange("minPrice", e.target.value)}
                className={`${fieldClass} px-4`}
              />

              <input
                type="number"
                inputMode="numeric"
                placeholder="Max ₱ / night"
                value={filters.maxPrice}
                onChange={(e) => handleFilterChange("maxPrice", e.target.value)}
                className={`${fieldClass} px-4`}
              />

              <button
                type="button"
                onClick={() => setFilters(emptyFilters)}
                disabled={!hasFilters}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-3 text-sm font-semibold text-ink-700 transition-colors hover:bg-sand-100 disabled:cursor-default disabled:text-gray-400 disabled:hover:bg-transparent"
              >
                <X className="h-4 w-4" />
                Clear
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Results */}
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        {!loading && !error && properties.length > 0 && (
          <p className="mb-6 flex items-center gap-2 text-sm text-gray-600">
            <SlidersHorizontal className="h-4 w-4 text-ink-400" />
            {properties.length} {properties.length === 1 ? "stay" : "stays"}
            {hasStay
              ? ` free ${shortDate(filters.checkIn)} to ${shortDate(filters.checkOut)} (${nights} ${nights === 1 ? "night" : "nights"})`
              : hasFilters
              ? " match your search"
              : " available"}
          </p>
        )}

        {loading ? (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {[...Array(6)].map((_, i) => (
              <div key={i} className="card animate-pulse">
                <div className="aspect-[4/3] bg-sand-200"></div>
                <div className="space-y-3 p-5">
                  <div className="h-5 rounded bg-sand-200"></div>
                  <div className="h-4 w-2/3 rounded bg-sand-200"></div>
                  <div className="h-6 w-1/3 rounded bg-sand-200"></div>
                </div>
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="card mx-auto max-w-md p-10 text-center">
            <p className="font-display text-2xl font-semibold text-ink-900">
              Something went wrong
            </p>
            <p className="mt-2 text-gray-600">{error}</p>
            <button onClick={fetchProperties} className="btn-primary mt-6">
              Try again
            </button>
          </div>
        ) : properties.length === 0 ? (
          <div className="card mx-auto max-w-md p-10 text-center">
            <p className="font-display text-2xl font-semibold text-ink-900">
              No stays match that search
            </p>
            <p className="mt-2 text-gray-600">
              Try another city or a wider price range.
            </p>
            {hasFilters && (
              <button
                onClick={() => setFilters(emptyFilters)}
                className="btn-outline mt-6"
              >
                Clear filters
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {properties.map((property, i) => (
              <PropertyCard
                key={property.id}
                property={property}
                priority={i < 3}
                query={cardQuery}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
