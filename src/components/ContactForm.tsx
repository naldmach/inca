"use client";

import { FormEvent, useState } from "react";
import { ArrowRight, CheckCircle } from "lucide-react";

const inputClass =
  "w-full rounded-xl border border-sand-300 bg-sand-50 px-4 py-3 text-gray-900 placeholder:text-gray-400 transition focus:border-primary-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-primary-200";

const labelClass = "mb-2 block text-sm font-semibold text-ink-800";

type Status = "idle" | "sending" | "sent" | "error";

export default function ContactForm() {
  const [status, setStatus] = useState<Status>("idle");
  const [error, setError] = useState("");

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const data = Object.fromEntries(new FormData(form).entries());

    setStatus("sending");
    setError("");

    try {
      const response = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(data),
      });
      const result = await response.json().catch(() => ({}));

      if (!response.ok) {
        setError(result.error || "We couldn't send your message. Please try again.");
        setStatus("error");
        return;
      }

      form.reset();
      setStatus("sent");
    } catch {
      setError("We couldn't reach the server. Check your connection and try again.");
      setStatus("error");
    }
  };

  if (status === "sent") {
    return (
      <div className="mt-8 rounded-2xl bg-ink-50 p-8 text-center">
        <CheckCircle className="mx-auto h-12 w-12 text-ink-600" />
        <h3 className="mt-4 font-display text-2xl font-semibold text-ink-900">
          Message sent
        </h3>
        <p className="mt-2 text-gray-600">
          Thanks for reaching out. We&apos;ll reply to the email you gave us.
        </p>
        <button
          type="button"
          onClick={() => setStatus("idle")}
          className="btn-outline mt-6"
        >
          Send another message
        </button>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="mt-8 space-y-5">
      <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
        <div>
          <label htmlFor="firstName" className={labelClass}>
            First name
          </label>
          <input
            type="text"
            id="firstName"
            name="firstName"
            required
            maxLength={100}
            autoComplete="given-name"
            className={inputClass}
            placeholder="Juan"
          />
        </div>
        <div>
          <label htmlFor="lastName" className={labelClass}>
            Last name
          </label>
          <input
            type="text"
            id="lastName"
            name="lastName"
            maxLength={100}
            autoComplete="family-name"
            className={inputClass}
            placeholder="Dela Cruz"
          />
        </div>
      </div>

      <div>
        <label htmlFor="email" className={labelClass}>
          Email
        </label>
        <input
          type="email"
          id="email"
          name="email"
          required
          maxLength={254}
          autoComplete="email"
          className={inputClass}
          placeholder="you@example.com"
        />
      </div>

      <div>
        <label htmlFor="subject" className={labelClass}>
          Subject
        </label>
        <input
          type="text"
          id="subject"
          name="subject"
          maxLength={200}
          className={inputClass}
          placeholder="Booking question, hosting, payment..."
        />
      </div>

      <div>
        <label htmlFor="message" className={labelClass}>
          Message
        </label>
        <textarea
          id="message"
          name="message"
          rows={6}
          required
          maxLength={5000}
          className={inputClass}
          placeholder="Hi! I'd like to ask about..."
        ></textarea>
      </div>

      {/* Honeypot for bots, hidden from people and screen readers */}
      <div className="hidden" aria-hidden="true">
        <label htmlFor="website">Website</label>
        <input type="text" id="website" name="website" tabIndex={-1} autoComplete="off" />
      </div>

      {status === "error" && (
        <p role="alert" className="rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={status === "sending"}
        className="btn-primary w-full py-3.5 text-base disabled:opacity-60"
      >
        {status === "sending" ? "Sending..." : "Send message"}
        {status !== "sending" && <ArrowRight className="h-4 w-4" />}
      </button>
    </form>
  );
}
