// Manual settlement methods. There is no payment gateway here: the host
// publishes where to send money, the guest transfers and submits a reference,
// and the host confirms. Nothing in this file touches card data.

export type PaymentMethodId = "bank_transfer" | "gcash" | "paymaya";

export interface PaymentMethodField {
  key: string;
  label: string;
  placeholder: string;
}

export interface PaymentMethodSpec {
  id: PaymentMethodId;
  label: string;
  description: string;
  // What the host fills in when setting up their place
  fields: PaymentMethodField[];
  // What the guest is told to send
  referenceLabel: string;
}

export const PAYMENT_METHODS: PaymentMethodSpec[] = [
  {
    id: "bank_transfer",
    label: "Bank transfer",
    description: "Guests transfer to your bank account.",
    fields: [
      { key: "bank_name", label: "Bank name", placeholder: "BPI" },
      { key: "account_name", label: "Account name", placeholder: "Juan dela Cruz" },
      { key: "account_number", label: "Account number", placeholder: "1234 5678 90" },
    ],
    referenceLabel: "Transaction reference number",
  },
  {
    id: "gcash",
    label: "GCash",
    description: "Guests send to your GCash number.",
    fields: [
      { key: "account_name", label: "Registered name", placeholder: "Juan dela Cruz" },
      { key: "mobile_number", label: "GCash number", placeholder: "0917 123 4567" },
    ],
    referenceLabel: "GCash reference number",
  },
  {
    id: "paymaya",
    label: "PayMaya",
    description: "Guests send to your PayMaya account.",
    fields: [
      { key: "account_name", label: "Registered name", placeholder: "Juan dela Cruz" },
      { key: "mobile_number", label: "PayMaya number", placeholder: "0917 123 4567" },
    ],
    referenceLabel: "PayMaya reference number",
  },
];

// { gcash: { account_name: "...", mobile_number: "..." }, ... }
export type HostPaymentDetails = Partial<
  Record<PaymentMethodId, Record<string, string>>
>;

export function getMethodSpec(id: string): PaymentMethodSpec | undefined {
  return PAYMENT_METHODS.find((m) => m.id === id);
}

// A method counts as offered only when every one of its fields is filled in,
// so a guest is never shown a half-configured payout destination.
export function enabledMethods(
  details: HostPaymentDetails | null | undefined
): PaymentMethodSpec[] {
  if (!details) return [];

  return PAYMENT_METHODS.filter((method) => {
    const values = details[method.id];
    if (!values) return false;
    return method.fields.every((field) => values[field.key]?.trim());
  });
}

export function countNights(checkIn: string, checkOut: string): number {
  const start = new Date(checkIn);
  const end = new Date(checkOut);
  const ms = end.getTime() - start.getTime();
  return Math.max(0, Math.round(ms / (1000 * 60 * 60 * 24)));
}

// ---------------------------------------------------------------------------
// Site-wide payment methods (payment_methods table), managed by the admin.
// Each one has a QR code for the guest to scan. These replace the per-listing
// details above for guest checkout; the old shapes stay for the host wizard.

export type PaymentKind = "bank" | "gcash" | "maya" | "other";

export interface PaymentKindSpec {
  id: PaymentKind;
  label: string;
  numberLabel: string;
  referenceLabel: string;
}

export const PAYMENT_KINDS: PaymentKindSpec[] = [
  {
    id: "bank",
    label: "Bank transfer",
    numberLabel: "Account number",
    referenceLabel: "Transaction reference number",
  },
  {
    id: "gcash",
    label: "GCash",
    numberLabel: "GCash number",
    referenceLabel: "GCash reference number",
  },
  {
    id: "maya",
    label: "Maya",
    numberLabel: "Maya number",
    referenceLabel: "Maya reference number",
  },
  {
    id: "other",
    label: "Other",
    numberLabel: "Account or number",
    referenceLabel: "Reference number",
  },
];

export function getKindSpec(kind: string | null | undefined): PaymentKindSpec {
  return (
    PAYMENT_KINDS.find((k) => k.id === kind) ??
    PAYMENT_KINDS[PAYMENT_KINDS.length - 1]
  );
}

export function isPaymentKind(value: unknown): value is PaymentKind {
  return PAYMENT_KINDS.some((k) => k.id === value);
}

// What a guest sees for one way to pay.
export interface PaymentMethod {
  id: number;
  kind: PaymentKind;
  label: string;
  account_name: string;
  account_number: string | null;
  instructions: string | null;
  qr_image_url: string | null;
}

export const PUBLIC_METHOD_COLUMNS =
  "id, kind, label, account_name, account_number, instructions, qr_image_url";

export const PROOF_BUCKET = "payment-proofs";
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
// Vercel functions accept request bodies up to 4.5 MB.
export const MAX_IMAGE_BYTES = 4 * 1024 * 1024;

// Returns an error string for a file that can't be stored, or null.
export function checkImage(file: File): string | null {
  if (!IMAGE_TYPES.includes(file.type)) {
    return "Use a JPG, PNG or WebP image";
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return "The image must be 4 MB or smaller";
  }
  return null;
}

export function imageExtension(file: File): string {
  if (file.type === "image/png") return "png";
  if (file.type === "image/webp") return "webp";
  return "jpg";
}
