"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";

interface HostBooking {
  id: number;
  listing: string;
  guest_name: string;
  check_in: string;
  check_out: string;
  total: number;
  percent: number;
  adminShare: number;
  hostShare: number;
  paidOut: boolean;
  paidAt: string | null;
}

interface Host {
  id: number;
  name: string;
  email: string;
  approved: boolean;
  listings: { id: number; title: string; city: string | null; status: string }[];
  bookings: HostBooking[];
  totals: { bookings: number; total: number; adminShare: number; hostShare: number; paidOut: number; owed: number };
}

const peso = (n: number) =>
  `₱${n.toLocaleString("en-PH", { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

const day = (iso: string) =>
  new Date(`${iso.slice(0, 10)}T00:00:00`).toLocaleDateString("en-PH", { month: "short", day: "numeric" });

export default function AdminHostsPage() {
  const router = useRouter();
  const [hosts, setHosts] = useState<Host[]>([]);
  const [percent, setPercent] = useState<number>(0);
  const [percentInput, setPercentInput] = useState("");
  const [loading, setLoading] = useState(true);
  const [savingPercent, setSavingPercent] = useState(false);
  const [paying, setPaying] = useState<number | null>(null);
  const [confirming, setConfirming] = useState<number | null>(null);
  const [open, setOpen] = useState<number | null>(null);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    const response = await fetch("/api/admin/hosts");
    if (response.status === 401 || response.status === 403) {
      router.push("/admin/login");
      return;
    }
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      setError(data.error || "Could not load hosts");
    } else {
      setHosts(data.hosts || []);
      setPercent(data.commissionPercent ?? 0);
      setPercentInput(String(data.commissionPercent ?? 0));
    }
    setLoading(false);
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  const savePercent = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPercent(true);
    setError("");
    setNotice("");
    try {
      const response = await fetch("/api/admin/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ commissionPercent: Number(percentInput) }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Could not save the percentage");
        return;
      }
      setNotice(`Saved. You keep ${data.commissionPercent}% of each booking paid from now on.`);
      await load();
    } finally {
      setSavingPercent(false);
    }
  };

  const markPaid = async (host: Host) => {
    setPaying(host.id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(`/api/admin/hosts/${host.id}/payout`, { method: "POST" });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) {
        setError(data.error || "Could not mark the payout");
        return;
      }
      setNotice(`Marked ${peso(data.paid)} as paid to ${host.name}.`);
      await load();
    } finally {
      setPaying(null);
      setConfirming(null);
    }
  };

  const owedTotal = hosts.reduce((acc, h) => acc + h.totals.owed, 0);

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-700 hover:text-primary-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Dashboard
        </Link>

        <h1 className="mt-4 font-display text-3xl font-semibold text-ink-900">Hosts</h1>
        <p className="mt-1 text-gray-600">
          Guests pay your payment methods. You keep your percentage and send each host the rest.
        </p>

        <form onSubmit={savePercent} className="mt-6 flex flex-wrap items-end gap-3 rounded-xl border border-gray-200 bg-white p-5">
          <div>
            <label htmlFor="percent" className="block text-sm font-medium text-gray-700">
              Your percentage of each booking
            </label>
            <div className="mt-1 flex items-center gap-2">
              <input
                id="percent"
                type="number"
                min={0}
                max={100}
                step="0.5"
                value={percentInput}
                onChange={(e) => setPercentInput(e.target.value)}
                className="w-28 rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500"
              />
              <span className="text-gray-700">%</span>
            </div>
          </div>
          <button type="submit" disabled={savingPercent} className="btn-primary px-4 py-2 disabled:opacity-50">
            {savingPercent ? "Saving..." : "Save"}
          </button>
          <p className="w-full text-sm text-gray-600">
            {percent > 0
              ? `Now ${percent}%. A booking keeps the percentage in force when you confirmed its payment.`
              : "Not set yet, so hosts get the full amount until you fill it in."}
          </p>
        </form>

        {notice && <div className="mt-6 rounded-lg bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>}
        {error && (
          <div role="alert" className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <p className="mt-8 text-gray-600">Loading hosts...</p>
        ) : hosts.length === 0 ? (
          <p className="mt-8 text-gray-700">No hosts yet. They appear here once they add a place.</p>
        ) : (
          <>
            <p className="mt-8 text-sm font-medium text-gray-900">
              {owedTotal > 0 ? `You owe hosts ${peso(owedTotal)} in all.` : "You're paid up with every host."}
            </p>
            <ul className="mt-4 space-y-4">
              {hosts.map((host) => {
                const live = host.listings.filter((l) => l.status === "active").length;
                const waiting = host.listings.filter((l) => l.status === "pending").length;
                return (
                  <li key={host.id} className="rounded-xl border border-gray-200 bg-white p-5">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div>
                        <p className="font-semibold text-gray-900">{host.name}</p>
                        <a href={`mailto:${host.email}`} className="text-sm text-primary-600 hover:underline">
                          {host.email}
                        </a>
                        <p className="mt-1 text-sm text-gray-600">
                          {host.listings.length} {host.listings.length === 1 ? "listing" : "listings"}: {live} showing
                          {waiting > 0 ? `, ${waiting} waiting for review` : ""}
                          {host.approved ? "" : ". First listing not approved yet"}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm text-gray-600">You owe</p>
                        <p className="text-2xl font-semibold text-gray-900">{peso(host.totals.owed)}</p>
                        {host.totals.owed > 0 &&
                          (confirming === host.id ? (
                            <div className="mt-2 flex justify-end gap-2">
                              <button
                                type="button"
                                onClick={() => markPaid(host)}
                                disabled={paying === host.id}
                                className="btn-primary px-3 py-1.5 text-sm disabled:opacity-50"
                              >
                                {paying === host.id ? "Saving..." : "Yes, I sent it"}
                              </button>
                              <button type="button" onClick={() => setConfirming(null)} className="btn-outline px-3 py-1.5 text-sm">
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirming(host.id)}
                              className="btn-outline mt-2 px-3 py-1.5 text-sm"
                            >
                              Mark {peso(host.totals.owed)} as paid
                            </button>
                          ))}
                      </div>
                    </div>

                    <div className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
                      <div>
                        <p className="text-gray-600">Paid bookings</p>
                        <p className="font-medium text-gray-900">{host.totals.bookings}</p>
                      </div>
                      <div>
                        <p className="text-gray-600">Guests paid</p>
                        <p className="font-medium text-gray-900">{peso(host.totals.total)}</p>
                      </div>
                      <div>
                        <p className="text-gray-600">Your share</p>
                        <p className="font-medium text-gray-900">{peso(host.totals.adminShare)}</p>
                      </div>
                      <div>
                        <p className="text-gray-600">Paid to host</p>
                        <p className="font-medium text-gray-900">{peso(host.totals.paidOut)}</p>
                      </div>
                    </div>

                    {host.bookings.length > 0 && (
                      <button
                        type="button"
                        onClick={() => setOpen(open === host.id ? null : host.id)}
                        className="mt-4 text-sm font-medium text-primary-600 hover:text-primary-700"
                      >
                        {open === host.id ? "Hide bookings" : "Show bookings"}
                      </button>
                    )}

                    {open === host.id && (
                      <div className="mt-3 overflow-x-auto">
                        <table className="w-full text-left text-sm">
                          <thead className="text-gray-600">
                            <tr>
                              <th className="py-2 pr-3 font-medium">Stay</th>
                              <th className="py-2 pr-3 font-medium">Listing</th>
                              <th className="py-2 pr-3 font-medium">Guest</th>
                              <th className="py-2 pr-3 text-right font-medium">Paid</th>
                              <th className="py-2 pr-3 text-right font-medium">You</th>
                              <th className="py-2 pr-3 text-right font-medium">Host</th>
                              <th className="py-2 font-medium">Payout</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-gray-100">
                            {host.bookings.map((b) => (
                              <tr key={b.id}>
                                <td className="py-2 pr-3 whitespace-nowrap">
                                  {day(b.check_in)} to {day(b.check_out)}
                                </td>
                                <td className="py-2 pr-3">{b.listing}</td>
                                <td className="py-2 pr-3">{b.guest_name}</td>
                                <td className="py-2 pr-3 text-right">{peso(b.total)}</td>
                                <td className="py-2 pr-3 text-right">
                                  {peso(b.adminShare)} <span className="text-gray-500">({b.percent}%)</span>
                                </td>
                                <td className="py-2 pr-3 text-right">{peso(b.hostShare)}</td>
                                <td className="py-2 whitespace-nowrap">
                                  {b.paidOut && b.paidAt ? `Paid ${day(b.paidAt)}` : "Owed"}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </div>
  );
}
