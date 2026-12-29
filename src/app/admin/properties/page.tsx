"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import Image from "next/image";
import { ArrowLeft, Eye, Plus } from "lucide-react";

interface Property {
  id: number;
  title: string;
  location: string;
  price: number;
  guests: number;
  bedrooms: number;
  bathrooms: number;
  status: string;
  images: Array<{ url: string; is_primary: boolean }> | null;
  created_at: string;
  owner: { name: string; email: string; role: string } | null;
}

const STATUS_LABEL: Record<string, string> = {
  active: "Showing",
  pending: "Waiting for review",
  draft: "Draft",
  inactive: "Hidden",
};

const STATUS_COLOR: Record<string, string> = {
  active: "bg-success-100 text-success-800",
  pending: "bg-warning-100 text-warning-800",
  draft: "bg-gray-100 text-gray-800",
  inactive: "bg-gray-100 text-gray-800",
};

export default function PropertiesPage() {
  const [properties, setProperties] = useState<Property[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const router = useRouter();

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/properties");
      if (response.status === 401 || response.status === 403) {
        router.push("/admin/login");
        return;
      }
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Could not load listings");
        return;
      }
      setProperties(data.properties || []);
    } catch {
      setError("Network error loading listings.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (id: number, status: string) => {
    setBusyId(id);
    setError("");
    try {
      const response = await fetch("/api/admin/properties", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Could not change that listing");
        return;
      }
      setProperties((prev) => prev.map((p) => (p.id === id ? { ...p, status } : p)));
    } catch {
      setError("Network error. Try again.");
    } finally {
      setBusyId(null);
    }
  };

  const waiting = properties.filter((p) => p.status === "pending").length;

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <p className="text-gray-600">Loading listings...</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-700 hover:text-primary-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Dashboard
        </Link>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl font-semibold text-ink-900">Properties</h1>
            <p className="mt-1 text-gray-600">
              {waiting > 0
                ? `${waiting} sent in by hosts ${waiting === 1 ? "is" : "are"} waiting for you to check.`
                : "A host's first listing waits here until you approve it."}
            </p>
          </div>
          <button
            onClick={() => router.push("/become-a-host/start")}
            className="btn-primary flex items-center"
          >
            <Plus className="mr-2 h-4 w-4" />
            Add a listing
          </button>
        </div>

        {error && (
          <div className="mt-6 rounded-md border border-red-200 bg-red-50 px-4 py-3 text-red-700">
            {error}
          </div>
        )}

        {properties.length === 0 ? (
          <p className="mt-10 text-center text-gray-600">No listings yet.</p>
        ) : (
          <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {properties.map((property) => {
              const primaryImage =
                property.images?.find((img) => img.is_primary) || property.images?.[0];
              const busy = busyId === property.id;

              return (
                <div key={property.id} className="card-hover">
                  <div className="relative h-48">
                    {primaryImage ? (
                      <Image src={primaryImage.url} alt={property.title} fill className="object-cover" />
                    ) : (
                      <div className="flex h-full w-full items-center justify-center bg-gray-200">
                        <span className="text-gray-500">No photo</span>
                      </div>
                    )}
                    <span
                      className={`absolute right-2 top-2 rounded-full px-2 py-1 text-xs font-medium ${
                        STATUS_COLOR[property.status] || STATUS_COLOR.draft
                      }`}
                    >
                      {STATUS_LABEL[property.status] || property.status}
                    </span>
                  </div>

                  <div className="p-4">
                    <h3 className="mb-1 line-clamp-2 text-lg font-semibold text-gray-900">
                      {property.title}
                    </h3>
                    <p className="text-gray-600">{property.location}</p>
                    {property.owner && property.owner.role !== "admin" && (
                      <p className="mt-1 text-sm text-gray-600">
                        From {property.owner.name}{" "}
                        <a href={`mailto:${property.owner.email}`} className="text-primary-600 hover:underline">
                          {property.owner.email}
                        </a>
                      </p>
                    )}

                    <div className="mt-3 flex items-center justify-between text-sm text-gray-600">
                      <span>{property.bedrooms} bed</span>
                      <span>{property.bathrooms} bath</span>
                      <span>{property.guests} guests</span>
                      <span className="font-semibold text-primary-600">₱{property.price}/night</span>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2">
                      {property.status === "active" ? (
                        <>
                          <Link
                            href={`/properties/${property.id}`}
                            className="btn-outline inline-flex items-center px-3 py-1.5 text-sm"
                          >
                            <Eye className="mr-1.5 h-4 w-4" />
                            View
                          </Link>
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => setStatus(property.id, "inactive")}
                            className="btn-outline px-3 py-1.5 text-sm disabled:opacity-50"
                          >
                            Hide from guests
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => setStatus(property.id, "active")}
                          className="btn-primary px-3 py-1.5 text-sm disabled:opacity-50"
                        >
                          {property.status === "pending" ? "Approve and show" : "Show to guests"}
                        </button>
                      )}
                      <Link
                        href={`/become-a-host/start?edit=${property.id}`}
                        className="btn-outline px-3 py-1.5 text-sm"
                      >
                        Edit
                      </Link>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
