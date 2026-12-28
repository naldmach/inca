import { createAdminClient } from "@/lib/supabase/admin";
import { PROPERTY_IMAGE_BUCKET } from "@/lib/storage";
import {
  checkImage,
  imageExtension,
  isPaymentKind,
  type PaymentKind,
} from "@/lib/payments";

export const MISSING_TABLE_ERROR =
  "The payment_methods table is missing. Run database/add-payment-methods.sql in the Supabase SQL Editor.";

export function isMissingTable(message: string) {
  return /payment_methods/.test(message) && /does not exist|schema cache/.test(message);
}

export interface MethodFields {
  kind: PaymentKind;
  label: string;
  account_name: string;
  account_number: string | null;
  instructions: string | null;
  is_active: boolean;
  sort_order: number;
}

function text(form: FormData, key: string) {
  const value = form.get(key);
  return typeof value === "string" ? value.trim() : "";
}

// Reads and checks the admin form. Returns the fields or an error message.
export function readMethodForm(
  form: FormData
): { fields: MethodFields } | { error: string } {
  const kind = text(form, "kind");
  if (!isPaymentKind(kind)) return { error: "Choose a payment type" };

  const label = text(form, "label");
  if (!label || label.length > 80) {
    return { error: "Give it a name of up to 80 characters, like BPI or GCash" };
  }

  const accountName = text(form, "account_name");
  if (!accountName || accountName.length > 120) {
    return { error: "Enter the account name guests will see" };
  }

  const accountNumber = text(form, "account_number");
  if (accountNumber.length > 60) return { error: "The account number is too long" };

  const instructions = text(form, "instructions");
  if (instructions.length > 500) {
    return { error: "Keep the instructions to 500 characters" };
  }

  return {
    fields: {
      kind,
      label,
      account_name: accountName,
      account_number: accountNumber || null,
      instructions: instructions || null,
      is_active: text(form, "is_active") !== "false",
      sort_order: Number.parseInt(text(form, "sort_order"), 10) || 0,
    },
  };
}

// The QR picture is optional on the form. Returns null when none was sent.
export async function uploadQr(
  form: FormData
): Promise<{ url: string; path: string } | { error: string } | null> {
  const file = form.get("qr_image");
  if (!(file instanceof File) || file.size === 0) return null;

  const problem = checkImage(file);
  if (problem) return { error: problem };

  const supabase = createAdminClient();
  const path = `payment-qr/${crypto.randomUUID()}.${imageExtension(file)}`;
  const { error } = await supabase.storage
    .from(PROPERTY_IMAGE_BUCKET)
    .upload(path, file, { contentType: file.type, upsert: false });

  if (error) return { error: error.message };

  const { data } = supabase.storage.from(PROPERTY_IMAGE_BUCKET).getPublicUrl(path);
  return { url: data.publicUrl, path };
}

export async function removeQr(path: string | null | undefined) {
  if (!path) return;
  const supabase = createAdminClient();
  await supabase.storage.from(PROPERTY_IMAGE_BUCKET).remove([path]);
}
