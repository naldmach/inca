"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Pencil, Plus, QrCode, Trash2 } from "lucide-react";
import { getKindSpec, PAYMENT_KINDS, type PaymentKind } from "@/lib/payments";

interface Method {
  id: number;
  kind: PaymentKind;
  label: string;
  account_name: string;
  account_number: string | null;
  instructions: string | null;
  qr_image_url: string | null;
  is_active: boolean;
  sort_order: number;
}

interface Draft {
  kind: PaymentKind;
  label: string;
  account_name: string;
  account_number: string;
  instructions: string;
  is_active: boolean;
  sort_order: number;
}

const EMPTY: Draft = {
  kind: "gcash",
  label: "GCash",
  account_name: "",
  account_number: "",
  instructions: "",
  is_active: true,
  sort_order: 0,
};

const inputClass =
  "mt-1 w-full rounded-lg border border-gray-300 px-3 py-2 text-gray-900 focus:border-primary-500 focus:outline-none focus:ring-1 focus:ring-primary-500";

export default function AdminPaymentMethodsPage() {
  const router = useRouter();
  const [methods, setMethods] = useState<Method[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  // null = form closed, 0 = adding a new one, otherwise the id being edited
  const [editingId, setEditingId] = useState<number | null>(null);
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [qrFile, setQrFile] = useState<File | null>(null);
  const [qrPreview, setQrPreview] = useState<string | null>(null);
  const [removeQr, setRemoveQr] = useState(false);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const load = useCallback(async () => {
    try {
      const response = await fetch("/api/admin/payment-methods");

      if (response.status === 401 || response.status === 403) {
        router.push("/admin/login");
        return;
      }

      const data = await response.json();
      if (!response.ok) {
        setError(data.error || "Could not load payment methods");
        return;
      }

      setMethods(data.methods || []);
    } catch {
      setError("Network error loading payment methods.");
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    load();
  }, [load]);

  // Free the local preview URL when it changes or the page closes
  useEffect(() => {
    return () => {
      if (qrPreview?.startsWith("blob:")) URL.revokeObjectURL(qrPreview);
    };
  }, [qrPreview]);

  const openForm = (method?: Method) => {
    setFormError("");
    setQrFile(null);
    setRemoveQr(false);

    if (method) {
      setEditingId(method.id);
      setDraft({
        kind: method.kind,
        label: method.label,
        account_name: method.account_name,
        account_number: method.account_number ?? "",
        instructions: method.instructions ?? "",
        is_active: method.is_active,
        sort_order: method.sort_order,
      });
      setQrPreview(method.qr_image_url);
    } else {
      setEditingId(0);
      setDraft({ ...EMPTY, sort_order: methods.length });
      setQrPreview(null);
    }
  };

  const closeForm = () => {
    setEditingId(null);
    setQrFile(null);
    setQrPreview(null);
  };

  const pickKind = (kind: PaymentKind) => {
    setDraft((prev) => {
      // Keep a name the admin typed; only swap the default label
      const defaultLabels = PAYMENT_KINDS.map((k) => k.label);
      const label =
        !prev.label || defaultLabels.includes(prev.label)
          ? kind === "other"
            ? ""
            : getKindSpec(kind).label
          : prev.label;
      return { ...prev, kind, label };
    });
  };

  const pickQr = (file: File | null) => {
    setQrFile(file);
    setRemoveQr(false);
    setQrPreview(file ? URL.createObjectURL(file) : null);
  };

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFormError("");

    const form = new FormData();
    form.set("kind", draft.kind);
    form.set("label", draft.label);
    form.set("account_name", draft.account_name);
    form.set("account_number", draft.account_number);
    form.set("instructions", draft.instructions);
    form.set("is_active", String(draft.is_active));
    form.set("sort_order", String(draft.sort_order));
    if (qrFile) form.set("qr_image", qrFile);
    if (removeQr) form.set("remove_qr", "true");

    try {
      const response = await fetch(
        editingId
          ? `/api/admin/payment-methods/${editingId}`
          : "/api/admin/payment-methods",
        { method: editingId ? "PATCH" : "POST", body: form }
      );
      const data = await response.json();

      if (!response.ok) {
        setFormError(data.error || "Could not save this payment method");
        return;
      }

      setMethods((prev) =>
        editingId
          ? prev.map((m) => (m.id === editingId ? data.method : m))
          : [...prev, data.method]
      );
      closeForm();
    } catch {
      setFormError("Network error. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (method: Method) => {
    const form = new FormData();
    form.set("kind", method.kind);
    form.set("label", method.label);
    form.set("account_name", method.account_name);
    form.set("account_number", method.account_number ?? "");
    form.set("instructions", method.instructions ?? "");
    form.set("is_active", String(!method.is_active));
    form.set("sort_order", String(method.sort_order));

    setError("");
    const response = await fetch(`/api/admin/payment-methods/${method.id}`, {
      method: "PATCH",
      body: form,
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not update this payment method");
      return;
    }
    setMethods((prev) => prev.map((m) => (m.id === method.id ? data.method : m)));
  };

  const remove = async (method: Method) => {
    if (
      !window.confirm(
        `Delete ${method.label}? Guests will stop seeing it. Turning it off keeps it for later instead.`
      )
    ) {
      return;
    }

    setError("");
    const response = await fetch(`/api/admin/payment-methods/${method.id}`, {
      method: "DELETE",
    });
    const data = await response.json();
    if (!response.ok) {
      setError(data.error || "Could not delete this payment method");
      return;
    }
    setMethods((prev) => prev.filter((m) => m.id !== method.id));
  };

  const kind = getKindSpec(draft.kind);
  const activeCount = methods.filter((m) => m.is_active).length;

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 lg:px-8">
        <Link
          href="/admin"
          className="inline-flex items-center gap-2 text-sm font-medium text-gray-600 hover:text-gray-900"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to dashboard
        </Link>

        <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
          <div>
            <h1 className="text-3xl font-bold text-gray-900">Payment methods</h1>
            <p className="mt-2 text-gray-600">
              Guests pick one of these when they book, scan its QR code, then
              send you the reference number to confirm.
            </p>
          </div>
          {editingId === null && (
            <button
              type="button"
              onClick={() => openForm()}
              className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 font-medium text-white transition-colors duration-200 hover:bg-primary-700"
            >
              <Plus className="h-4 w-4" />
              Add a payment method
            </button>
          )}
        </div>

        {!loading && activeCount === 0 && editingId === null && !error && (
          <div className="mt-6 rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Guests can&apos;t book yet. Add at least one payment method and
            leave it turned on.
          </div>
        )}

        {error && (
          <div role="alert" className="mt-6 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {editingId !== null && (
          <form
            onSubmit={save}
            className="mt-8 space-y-5 rounded-xl border border-gray-200 bg-white p-6"
          >
            <h2 className="text-lg font-semibold text-gray-900">
              {editingId ? "Edit payment method" : "New payment method"}
            </h2>

            <fieldset>
              <legend className="text-sm font-medium text-gray-700">Type</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {PAYMENT_KINDS.map((k) => (
                  <button
                    key={k.id}
                    type="button"
                    onClick={() => pickKind(k.id)}
                    className={`rounded-full border px-4 py-1.5 text-sm font-medium transition-colors duration-200 ${
                      draft.kind === k.id
                        ? "border-primary-600 bg-primary-50 text-primary-700"
                        : "border-gray-300 text-gray-700 hover:border-gray-900"
                    }`}
                  >
                    {k.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label htmlFor="label" className="block text-sm font-medium text-gray-700">
                  Name guests see
                </label>
                <input
                  id="label"
                  required
                  maxLength={80}
                  value={draft.label}
                  onChange={(e) => setDraft({ ...draft, label: e.target.value })}
                  placeholder={draft.kind === "bank" ? "e.g. BPI or BDO" : "e.g. GCash"}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="account_name" className="block text-sm font-medium text-gray-700">
                  Account name
                </label>
                <input
                  id="account_name"
                  required
                  maxLength={120}
                  value={draft.account_name}
                  onChange={(e) => setDraft({ ...draft, account_name: e.target.value })}
                  placeholder="As it appears on the account"
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="account_number" className="block text-sm font-medium text-gray-700">
                  {kind.numberLabel} <span className="font-normal text-gray-500">(optional)</span>
                </label>
                <input
                  id="account_number"
                  maxLength={60}
                  value={draft.account_number}
                  onChange={(e) => setDraft({ ...draft, account_number: e.target.value })}
                  className={inputClass}
                />
              </div>
              <div>
                <label htmlFor="sort_order" className="block text-sm font-medium text-gray-700">
                  Order on the payment page
                </label>
                <input
                  id="sort_order"
                  type="number"
                  min={0}
                  value={draft.sort_order}
                  onChange={(e) => setDraft({ ...draft, sort_order: Number(e.target.value) })}
                  className={inputClass}
                />
              </div>
            </div>

            <div>
              <label htmlFor="instructions" className="block text-sm font-medium text-gray-700">
                Note for guests <span className="font-normal text-gray-500">(optional)</span>
              </label>
              <textarea
                id="instructions"
                rows={2}
                maxLength={500}
                value={draft.instructions}
                onChange={(e) => setDraft({ ...draft, instructions: e.target.value })}
                placeholder="e.g. Put your booking number in the message"
                className={inputClass}
              />
            </div>

            <div>
              <p className="text-sm font-medium text-gray-700">QR code</p>
              <div className="mt-2 flex flex-wrap items-start gap-4">
                <div className="flex h-40 w-40 items-center justify-center overflow-hidden rounded-lg border border-dashed border-gray-300 bg-gray-50">
                  {qrPreview && !removeQr ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={qrPreview} alt="QR code preview" className="h-full w-full object-contain" />
                  ) : (
                    <QrCode className="h-10 w-10 text-gray-300" />
                  )}
                </div>
                <div className="space-y-2 text-sm">
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={(e) => pickQr(e.target.files?.[0] ?? null)}
                    className="block text-sm text-gray-700 file:mr-3 file:rounded-lg file:border-0 file:bg-primary-50 file:px-3 file:py-2 file:font-medium file:text-primary-700"
                  />
                  <p className="text-gray-500">
                    A screenshot of the QR from the GCash, Maya or bank app.
                    JPG, PNG or WebP, up to 4 MB.
                  </p>
                  {editingId !== 0 && qrPreview && !qrFile && (
                    <label className="flex items-center gap-2 text-gray-700">
                      <input
                        type="checkbox"
                        checked={removeQr}
                        onChange={(e) => setRemoveQr(e.target.checked)}
                        className="accent-primary-600"
                      />
                      Remove the current QR code
                    </label>
                  )}
                </div>
              </div>
            </div>

            <label className="flex items-center gap-2 text-sm text-gray-700">
              <input
                type="checkbox"
                checked={draft.is_active}
                onChange={(e) => setDraft({ ...draft, is_active: e.target.checked })}
                className="accent-primary-600"
              />
              Show this to guests
            </label>

            {formError && (
              <div role="alert" className="rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
                {formError}
              </div>
            )}

            <div className="flex gap-3">
              <button
                type="submit"
                disabled={saving}
                className="rounded-lg bg-primary-600 px-5 py-2 font-medium text-white transition-colors duration-200 hover:bg-primary-700 disabled:opacity-60"
              >
                {saving ? "Saving..." : "Save"}
              </button>
              <button
                type="button"
                onClick={closeForm}
                className="rounded-lg border border-gray-300 px-5 py-2 font-medium text-gray-700 transition-colors duration-200 hover:bg-gray-50"
              >
                Cancel
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <p className="mt-8 text-gray-600">Loading payment methods...</p>
        ) : methods.length === 0 ? (
          editingId === null && !error && (
            <p className="mt-8 text-gray-600">No payment methods yet.</p>
          )
        ) : (
          <ul className="mt-8 grid gap-4 sm:grid-cols-2">
            {methods.map((method) => (
              <li
                key={method.id}
                className={`flex gap-4 rounded-xl border bg-white p-5 ${
                  method.is_active ? "border-gray-200" : "border-gray-200 opacity-60"
                }`}
              >
                <div className="flex h-24 w-24 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                  {method.qr_image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={method.qr_image_url}
                      alt={`${method.label} QR code`}
                      className="h-full w-full object-contain"
                    />
                  ) : (
                    <span className="px-2 text-center text-xs text-gray-500">No QR yet</span>
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <p className="font-semibold text-gray-900">{method.label}</p>
                  <p className="text-sm text-gray-600">{getKindSpec(method.kind).label}</p>
                  <p className="mt-1 truncate text-sm text-gray-900">{method.account_name}</p>
                  {method.account_number && (
                    <p className="truncate font-mono text-sm text-gray-700">
                      {method.account_number}
                    </p>
                  )}
                  <div className="mt-3 flex flex-wrap gap-3 text-sm">
                    <button
                      type="button"
                      onClick={() => openForm(method)}
                      className="inline-flex items-center gap-1 font-medium text-primary-600 hover:text-primary-700"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => toggleActive(method)}
                      className="font-medium text-gray-700 hover:text-gray-900"
                    >
                      {method.is_active ? "Turn off" : "Turn on"}
                    </button>
                    <button
                      type="button"
                      onClick={() => remove(method)}
                      className="inline-flex items-center gap-1 font-medium text-red-600 hover:text-red-700"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Delete
                    </button>
                  </div>
                </div>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
