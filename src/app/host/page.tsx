"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";

interface Listing {
  id: number;
  title: string;
  city: string | null;
  price: number | string;
  status: string;
  images: { url: string }[] | null;
}

interface Earnings {
  bookings: number;
  total: number;
  adminShare: number;
  hostShare: number;
  paidOut: number;
  owed: number;
}

const STATUS: Record<string, { label: string; tone: string }> = {
  active: { label: "Showing to guests", tone: "bg-green-50 text-green-700" },
  pending: { label: "Waiting for review", tone: "bg-amber-50 text-amber-700" },
  draft: { label: "Draft", tone: "bg-gray-100 text-gray-700" },
  inactive: { label: "Hidden from guests", tone: "bg-gray-100 text-gray-700" },
};

const peso = (n: number) =>
  `₱${n.toLocaleString("en-PH", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

export default function HostListingsPage() {
  const [state, setState] = useState<"loading" | "anon" | "ready">("loading");
  const [listings, setListings] = useState<Listing[]>([]);
  const [earnings, setEarnings] = useState<Earnings | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [busy, setBusy] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/host/listings");
    if (response.status === 401) {
      setState("anon");
      return;
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data.error || "Could not load your listings");
      setState("ready");
      return;
    }
    setListings(data.listings || []);
    setEarnings(data.earnings || null);
    setState("ready");
  }, []);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("saved")) {
      setNotice("Your changes are saved.");
    }
    load();
  }, [load]);

  const remove = async (listing: Listing) => {
    setBusy(listing.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/host/listings/${listing.id}`, { method: "DELETE" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Could not delete the listing");
        return;
      }
      setNotice(
        data.hidden
          ? `"${listing.title}" has bookings, so it's hidden from guests instead of deleted.`
          : `"${listing.title}" is deleted.`
      );
      await load();
    } finally {
      setBusy(null);
      setConfirming(null);
    }
  };

  if (state === "loading") {
    return <div className="mx-auto max-w-3xl px-4 py-16 text-gray-600">Loading...</div>;
  }

  if (state === "anon") {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16">
        <h1 className="text-3xl font-bold text-gray-900">Your listings</h1>
        <p className="mt-4 text-gray-700">
          <Link href="/login?next=/host" className="font-medium text-primary-600 hover:text-primary-700">
            Log in
          </Link>{" "}
          to see and edit your listings.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white">
      <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-3xl font-bold text-gray-900">Your listings</h1>
          <Link href="/become-a-host/start" className="btn-primary px-5 py-2.5">
            Add a place
          </Link>
        </div>

        {notice && (
          <div className="mt-6 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>
        )}
        {error && (
          <div role="alert" className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {earnings && earnings.bookings > 0 && (
          <section className="mt-8 grid gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-gray-200 p-4">
              <p className="text-sm text-gray-600">Your share of paid bookings</p>
              <p className="mt-1 text-2xl font-semibold text-gray-900">{peso(earnings.hostShare)}</p>
            </div>
            <div className="rounded-xl border border-gray-200 p-4">
              <p className="text-sm text-gray-600">Paid to you</p>
              <p className="mt-1 text-2xl font-semibold text-gray-900">{peso(earnings.paidOut)}</p>
            </div>
            <div className="rounded-xl border border-gray-200 p-4">
              <p className="text-sm text-gray-600">Still to come</p>
              <p className="mt-1 text-2xl font-semibold text-gray-900">{peso(earnings.owed)}</p>
            </div>
          </section>
        )}

        {listings.length === 0 ? (
          <p className="mt-8 text-gray-700">
            You haven&apos;t added a place yet.{" "}
            <Link href="/become-a-host/start" className="font-medium text-primary-600 hover:text-primary-700">
              Add your first one
            </Link>
            .
          </p>
        ) : (
          <ul className="mt-8 divide-y divide-gray-200 rounded-xl border border-gray-200">
            {listings.map((listing) => {
              const status = STATUS[listing.status] || { label: listing.status, tone: "bg-gray-100 text-gray-700" };
              const cover = Array.isArray(listing.images) ? listing.images[0]?.url : undefined;
              return (
                <li key={listing.id} className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
                  {cover ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={cover} alt="" className="h-20 w-28 flex-none rounded-lg object-cover" />
                  ) : (
                    <div className="h-20 w-28 flex-none rounded-lg bg-gray-100" />
                  )}
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-gray-900">{listing.title}</p>
                    <p className="text-sm text-gray-600">
                      {listing.city} · {peso(Number(listing.price))} a night
                    </p>
                    <span className={`mt-1 inline-block rounded-full px-2.5 py-0.5 text-xs font-medium ${status.tone}`}>
                      {status.label}
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {listing.status === "active" && (
                      <Link href={`/properties/${listing.id}`} className="btn-outline px-3 py-1.5 text-sm">
                        View
                      </Link>
                    )}
                    <Link
                      href={`/become-a-host/start?edit=${listing.id}`}
                      className="btn-outline px-3 py-1.5 text-sm"
                    >
                      Edit
                    </Link>
                    {confirming === listing.id ? (
                      <>
                        <button
                          type="button"
                          onClick={() => remove(listing)}
                          disabled={busy === listing.id}
                          className="rounded-lg bg-red-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-60"
                        >
                          {busy === listing.id ? "Deleting..." : "Yes, delete"}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirming(null)}
                          className="btn-outline px-3 py-1.5 text-sm"
                        >
                          Keep it
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirming(listing.id)}
                        className="rounded-lg border border-red-200 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-50"
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}

        <p className="mt-8 text-sm text-gray-600">
          Guests pay the InCA Homes team, who keep a share of each booking and send
          you the rest.
        </p>
      </div>
    </div>
  );
}
