"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Mail } from "lucide-react";

interface ContactMessage {
  id: number;
  first_name: string;
  last_name: string | null;
  email: string;
  subject: string | null;
  message: string;
  status: "new" | "read";
  created_at: string;
}

// Matches RESET_REQUEST_SUBJECT in lib/password-reset.ts, which is server-only
const RESET_REQUEST_SUBJECT = "Password reset request";

interface ResetLink {
  link: string;
  name: string;
  email: string;
}

export default function AdminMessagesPage() {
  const [messages, setMessages] = useState<ContactMessage[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busyId, setBusyId] = useState<number | null>(null);
  const [resetLinks, setResetLinks] = useState<Record<number, ResetLink | string>>({});
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const router = useRouter();

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/messages");

      if (response.status === 401 || response.status === 403) {
        router.push("/admin/login");
        return;
      }

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Could not load messages");
        return;
      }

      setMessages(data.messages || []);
    } catch {
      setError("Network error loading messages.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  const setStatus = async (id: number, status: "new" | "read") => {
    setBusyId(id);
    try {
      const response = await fetch("/api/admin/messages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id, status }),
      });
      if (response.ok) {
        setMessages((prev) =>
          prev.map((m) => (m.id === id ? { ...m, status } : m))
        );
      }
    } finally {
      setBusyId(null);
    }
  };

  const makeResetLink = async (m: ContactMessage) => {
    setBusyId(m.id);
    try {
      const response = await fetch("/api/admin/password-reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: m.email }),
      });
      const data = await response.json().catch(() => ({}));
      setResetLinks((prev) => ({
        ...prev,
        [m.id]: response.ok ? (data as ResetLink) : data.error || "Could not make a link",
      }));
    } catch {
      setResetLinks((prev) => ({ ...prev, [m.id]: "Network error. Try again." }));
    } finally {
      setBusyId(null);
    }
  };

  const copyLink = async (id: number, link: string) => {
    try {
      await navigator.clipboard.writeText(link);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // The link is shown on screen, so it can still be copied by hand
    }
  };

  const unread = messages.filter((m) => m.status === "new").length;

  return (
    <div className="min-h-screen">
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <Link
          href="/admin"
          className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink-700 hover:text-primary-600"
        >
          <ArrowLeft className="h-4 w-4" />
          Dashboard
        </Link>

        <h1 className="mt-4 font-display text-3xl font-semibold text-ink-900">
          Messages
        </h1>
        <p className="mt-1 text-gray-600">
          Sent from the contact page.{" "}
          {!loading && !error && `${unread} unread of ${messages.length}.`}
        </p>

        {loading && <p className="mt-8 text-gray-500">Loading messages...</p>}

        {error && (
          <div className="mt-8 rounded-2xl border border-red-200 bg-red-50 p-5 text-red-800">
            {error}
          </div>
        )}

        {!loading && !error && messages.length === 0 && (
          <div className="mt-8 rounded-2xl border border-sand-200 bg-white p-10 text-center text-gray-500">
            <Mail className="mx-auto mb-3 h-10 w-10 text-sand-300" />
            No messages yet.
          </div>
        )}

        <ul className="mt-8 space-y-4">
          {messages.map((m) => (
            <li
              key={m.id}
              className={`rounded-2xl border bg-white p-5 shadow-card ${
                m.status === "new" ? "border-primary-200" : "border-sand-200"
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-ink-900">
                    {m.first_name} {m.last_name}
                    {m.status === "new" && (
                      <span className="ml-2 rounded-full bg-primary-100 px-2 py-0.5 text-xs font-semibold text-primary-700">
                        New
                      </span>
                    )}
                  </p>
                  <a
                    href={`mailto:${m.email}`}
                    className="text-sm text-primary-600 hover:underline"
                  >
                    {m.email}
                  </a>
                </div>
                <p className="text-sm text-gray-500">
                  {new Date(m.created_at).toLocaleString()}
                </p>
              </div>

              {m.subject && (
                <p className="mt-3 font-semibold text-gray-800">{m.subject}</p>
              )}
              <p className="mt-2 whitespace-pre-line text-gray-700">{m.message}</p>

              {m.subject === RESET_REQUEST_SUBJECT && (
                <div className="mt-4 rounded-xl bg-sand-50 p-4 text-sm">
                  {(() => {
                    const result = resetLinks[m.id];
                    if (!result) {
                      return (
                        <button
                          type="button"
                          disabled={busyId === m.id}
                          onClick={() => makeResetLink(m)}
                          className="btn-primary px-4 py-2 text-sm disabled:opacity-50"
                        >
                          Make reset link
                        </button>
                      );
                    }
                    if (typeof result === "string") {
                      return <p className="text-red-700">{result}</p>;
                    }
                    return (
                      <div className="space-y-3">
                        <p className="text-gray-700">
                          Send this link to {result.name || result.email}. It works once and
                          lasts 24 hours.
                        </p>
                        <input
                          readOnly
                          value={result.link}
                          onFocus={(e) => e.target.select()}
                          aria-label="Reset link"
                          className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 font-mono text-xs text-gray-800"
                        />
                        <div className="flex flex-wrap gap-3">
                          <button
                            type="button"
                            onClick={() => copyLink(m.id, result.link)}
                            className="btn-outline px-4 py-2 text-sm"
                          >
                            {copiedId === m.id ? "Copied" : "Copy link"}
                          </button>
                          <a
                            href={`mailto:${result.email}?subject=${encodeURIComponent(
                              "Your InCA Homes password reset link"
                            )}&body=${encodeURIComponent(
                              `Hi ${result.name || ""},\n\nHere is your link to set a new password for InCA Homes. It works once and lasts 24 hours:\n\n${result.link}\n\nInCA Homes`
                            )}`}
                            className="btn-primary px-4 py-2 text-sm"
                          >
                            Email it
                          </a>
                        </div>
                      </div>
                    );
                  })()}
                </div>
              )}

              <div className="mt-4 flex gap-3">
                <a
                  href={`mailto:${m.email}?subject=${encodeURIComponent(
                    `Re: ${m.subject || "Your message to InCA Homes"}`
                  )}`}
                  className="btn-primary px-4 py-2 text-sm"
                >
                  Reply by email
                </a>
                <button
                  type="button"
                  disabled={busyId === m.id}
                  onClick={() => setStatus(m.id, m.status === "new" ? "read" : "new")}
                  className="btn-outline px-4 py-2 text-sm disabled:opacity-50"
                >
                  {m.status === "new" ? "Mark as read" : "Mark as new"}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
