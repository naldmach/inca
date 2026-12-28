"use client";

import { use, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { CheckCircle2, Copy, Link2, QrCode } from "lucide-react";
import { getKindSpec, type PaymentMethod } from "@/lib/payments";

interface Booking {
  id: number;
  check_in: string;
  check_out: string;
  guests: number;
  nights: number;
  total_price: number;
  payment_status: string;
  payment_method: string | null;
  payment_method_id: number | null;
  payment_reference: string | null;
  has_proof?: boolean;
}

const MAX_PROOF_BYTES = 4 * 1024 * 1024;

const inputClass =
  "mt-1 w-full rounded-xl border border-sand-300 px-3 py-2.5 text-ink-900 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500";

export default function BookingPaymentPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  // Next 15 passes params as a promise to client pages
  const { id } = use(params);

  const [booking, setBooking] = useState<Booking | null>(null);
  const [property, setProperty] = useState<{ title: string; city: string } | null>(
    null
  );
  const [methods, setMethods] = useState<PaymentMethod[]>([]);

  const [selectedId, setSelectedId] = useState<number | null>(null);
  const [reference, setReference] = useState("");
  const [proof, setProof] = useState<File | null>(null);
  const [copied, setCopied] = useState(false);
  // The private link's key (?t=...). Guests without an account reach their
  // booking with it; the server also keeps it in a cookie on this browser.
  const [accessKey, setAccessKey] = useState<string | null>(null);
  const [keyRead, setKeyRead] = useState(false);
  const [linkCopied, setLinkCopied] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    const t = new URLSearchParams(window.location.search).get("t");
    setAccessKey(t && /^[A-Za-z0-9_-]{16,128}$/.test(t) ? t : null);
    setKeyRead(true);
  }, []);

  const keyHeaders = useCallback((): Record<string, string> => {
    return accessKey ? { "x-booking-token": accessKey } : {};
  }, [accessKey]);

  const load = useCallback(async () => {
    try {
      const response = await fetch(`/api/bookings/${id}`, {
        headers: keyHeaders(),
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Could not load this booking");
        return;
      }

      const list: PaymentMethod[] = data.paymentMethods || [];
      setBooking(data.booking);
      setProperty(data.property);
      setMethods(list);
      setSelectedId(
        list.find((m) => m.id === data.booking.payment_method_id)?.id ??
          list[0]?.id ??
          null
      );
    } catch {
      setError("Could not load this booking.");
    } finally {
      setLoading(false);
    }
  }, [id, keyHeaders]);

  useEffect(() => {
    if (keyRead) load();
  }, [keyRead, load]);

  const privateLink =
    accessKey && typeof window !== "undefined"
      ? `${window.location.origin}/bookings/${id}/pay?t=${accessKey}`
      : "";

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(privateLink);
      setLinkCopied(true);
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      // Clipboard can be blocked; the link is still on screen to copy by hand
    }
  };

  const copyNumber = async (value: string) => {
    try {
      await navigator.clipboard.writeText(value.replace(/\s/g, ""));
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard can be blocked; the number is still on screen
    }
  };

  const pickProof = (file: File | null) => {
    setError("");
    if (file && file.size > MAX_PROOF_BYTES) {
      setError("The screenshot must be 4 MB or smaller.");
      setProof(null);
      return;
    }
    setProof(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedId) return;

    setSubmitting(true);
    setError("");

    const form = new FormData();
    form.set("paymentMethodId", String(selectedId));
    form.set("paymentReference", reference);
    if (proof) form.set("proof", proof);

    try {
      const response = await fetch(`/api/bookings/${id}`, {
        method: "PATCH",
        headers: keyHeaders(),
        body: form,
      });

      const data = await response.json();

      if (!response.ok) {
        setError(data.error || "Could not submit your payment");
        return;
      }

      setBooking((prev) => (prev ? { ...prev, ...data.booking } : prev));
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen">
        <div className="mx-auto max-w-2xl px-4 py-16">
          <p className="text-gray-600">Loading your booking...</p>
        </div>
      </div>
    );
  }

  if (!booking) {
    return (
      <div className="min-h-screen">
        <div className="mx-auto max-w-2xl px-4 py-16">
          <p className="text-ink-900">{error || "Booking not found."}</p>
        </div>
      </div>
    );
  }

  const submitted = booking.payment_status === "submitted";
  const confirmed = booking.payment_status === "confirmed";
  const rejected = booking.payment_status === "rejected";
  const active = methods.find((m) => m.id === selectedId);
  const activeKind = getKindSpec(active?.kind);
  const total = `₱${Number(booking.total_price).toLocaleString()}`;

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-2xl px-4 py-12 sm:px-6 lg:px-8">
        <h1 className="font-display text-3xl font-semibold text-ink-900 md:text-4xl">
          {confirmed
            ? "Booking confirmed"
            : submitted
              ? "Payment sent"
              : "Pay for your stay"}
        </h1>

        {property && (
          <p className="mt-2 text-gray-600">
            {property.title} · {property.city}
          </p>
        )}

        {privateLink && (
          <section className="mt-8 rounded-2xl border border-primary-200 bg-primary-50 p-5">
            <div className="flex items-center gap-2 font-semibold text-ink-900">
              <Link2 className="h-4 w-4 text-primary-600" />
              Save your private booking link
            </div>
            <p className="mt-1 text-sm text-gray-700">
              This link is how you come back to this booking. Keep it to
              yourself, since anyone with it can see your booking.
            </p>
            <div className="mt-3 flex gap-2">
              <input
                readOnly
                value={privateLink}
                onFocus={(e) => e.currentTarget.select()}
                aria-label="Your private booking link"
                className="min-w-0 flex-1 rounded-xl border border-sand-300 bg-white px-3 py-2 text-sm text-ink-900"
              />
              <button
                type="button"
                onClick={copyLink}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-primary-600 px-3 py-2 text-sm font-medium text-white hover:bg-primary-700"
              >
                <Copy className="h-4 w-4" />
                {linkCopied ? "Copied" : "Copy"}
              </button>
            </div>
          </section>
        )}

        <section className="mt-8 rounded-2xl border border-sand-200 bg-white p-5">
          <h2 className="font-semibold text-ink-900">Booking #{booking.id}</h2>
          <dl className="mt-3 space-y-2 text-sm">
            <div className="flex justify-between">
              <dt className="text-gray-600">Check in</dt>
              <dd className="text-ink-900">{booking.check_in}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-600">Check out</dt>
              <dd className="text-ink-900">{booking.check_out}</dd>
            </div>
            <div className="flex justify-between">
              <dt className="text-gray-600">Guests</dt>
              <dd className="text-ink-900">{booking.guests}</dd>
            </div>
            <div className="flex justify-between border-t border-sand-200 pt-2 font-semibold">
              <dt className="text-ink-900">Total</dt>
              <dd className="text-ink-900">{total}</dd>
            </div>
          </dl>
        </section>

        {rejected && (
          <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-5">
            <p className="font-medium text-red-900">
              We couldn&apos;t match that payment yet
            </p>
            <p className="mt-1 text-sm text-red-800">
              Check the reference number in your app or bank and send it again
              below. Your booking is still held.
            </p>
          </div>
        )}

        {confirmed ? (
          <div className="mt-8 rounded-2xl border border-green-200 bg-green-50 p-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
              <div>
                <p className="font-medium text-green-900">
                  Your payment is confirmed
                </p>
                <p className="mt-1 text-sm text-green-800">
                  Your stay is booked. See you on {booking.check_in}.
                </p>
              </div>
            </div>
          </div>
        ) : submitted ? (
          <div className="mt-8 rounded-2xl border border-green-200 bg-green-50 p-5">
            <div className="flex items-start gap-3">
              <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-green-700" />
              <div>
                <p className="font-medium text-green-900">
                  Reference {booking.payment_reference} received
                  {booking.has_proof ? ", with your screenshot" : ""}
                </p>
                <p className="mt-1 text-sm text-green-800">
                  We&apos;ll check the payment and confirm your booking. You
                  can come back to this page to see when it&apos;s confirmed.
                </p>
              </div>
            </div>
            <Link
              href="/properties"
              className="mt-4 inline-block font-medium text-primary-600"
            >
              Browse more places
            </Link>
          </div>
        ) : methods.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-sand-200 bg-sand-50 p-5 text-sm text-gray-700">
            Payment options aren&apos;t set up yet. Your booking is saved, so
            please check back soon or{" "}
            <Link href="/contact" className="font-medium text-primary-600">
              contact us
            </Link>
            .
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="mt-8 space-y-6">
            <fieldset>
              <legend className="font-semibold text-ink-900">
                1. Choose how to pay
              </legend>
              <div className="mt-3 flex flex-wrap gap-2">
                {methods.map((method) => (
                  <button
                    key={method.id}
                    type="button"
                    aria-pressed={selectedId === method.id}
                    onClick={() => setSelectedId(method.id)}
                    className={`rounded-full border px-4 py-2 text-sm font-medium transition-colors duration-200 ${
                      selectedId === method.id
                        ? "border-primary-600 bg-primary-50 text-primary-700"
                        : "border-sand-300 bg-white text-ink-800 hover:border-ink-900"
                    }`}
                  >
                    {method.label}
                  </button>
                ))}
              </div>
            </fieldset>

            {active && (
              <section className="rounded-2xl border border-sand-200 bg-white p-5">
                <h2 className="font-semibold text-ink-900">
                  2. Scan and send {total}
                </h2>

                <div className="mt-4 flex flex-col items-center gap-5 sm:flex-row sm:items-start">
                  <div className="flex h-56 w-56 shrink-0 items-center justify-center overflow-hidden rounded-xl border border-sand-200 bg-white">
                    {active.qr_image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={active.qr_image_url}
                        alt={`${active.label} QR code`}
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="flex flex-col items-center gap-2 px-4 text-center text-sm text-gray-500">
                        <QrCode className="h-10 w-10 text-gray-300" />
                        No QR code for this one. Use the details instead.
                      </div>
                    )}
                  </div>

                  <dl className="w-full space-y-3 text-sm">
                    <div>
                      <dt className="text-gray-600">Account name</dt>
                      <dd className="font-medium text-ink-900">{active.account_name}</dd>
                    </div>
                    {active.account_number && (
                      <div>
                        <dt className="text-gray-600">{activeKind.numberLabel}</dt>
                        <dd className="flex items-center gap-2 font-mono font-medium text-ink-900">
                          {active.account_number}
                          <button
                            type="button"
                            onClick={() => copyNumber(active.account_number!)}
                            className="inline-flex items-center gap-1 font-sans text-xs font-medium text-primary-600 hover:text-primary-700"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            {copied ? "Copied" : "Copy"}
                          </button>
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt className="text-gray-600">Amount</dt>
                      <dd className="font-medium text-ink-900">{total}</dd>
                    </div>
                    {active.instructions && (
                      <p className="rounded-lg bg-sand-50 px-3 py-2 text-gray-700">
                        {active.instructions}
                      </p>
                    )}
                  </dl>
                </div>
              </section>
            )}

            {active && (
              <section className="rounded-2xl border border-sand-200 bg-white p-5">
                <h2 className="font-semibold text-ink-900">
                  3. Tell us you&apos;ve paid
                </h2>

                <label
                  htmlFor="reference"
                  className="mt-4 block text-sm font-medium text-gray-700"
                >
                  {activeKind.referenceLabel}
                </label>
                <input
                  id="reference"
                  type="text"
                  required
                  maxLength={100}
                  value={reference}
                  onChange={(e) => setReference(e.target.value)}
                  placeholder="e.g. 1234 567 890123"
                  className={inputClass}
                />

                <label
                  htmlFor="proof"
                  className="mt-4 block text-sm font-medium text-gray-700"
                >
                  Screenshot of the payment{" "}
                  <span className="font-normal text-gray-500">(optional)</span>
                </label>
                <input
                  id="proof"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => pickProof(e.target.files?.[0] ?? null)}
                  className="mt-1 block w-full text-sm text-gray-700 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-2 file:font-medium file:text-primary-700"
                />
                <p className="mt-2 text-sm text-gray-600">
                  The reference number is on the receipt screen of your app or
                  bank. A screenshot helps us confirm faster.
                </p>
              </section>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={submitting || !selectedId}
              className="w-full rounded-xl bg-primary-600 px-6 py-3 font-medium text-white transition-colors duration-200 hover:bg-primary-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {submitting ? "Sending..." : "I've paid"}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
