import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { requireAdmin } from "@/lib/require-admin";
import {
  isMissingTable,
  MISSING_TABLE_ERROR,
  readMethodForm,
  uploadQr,
} from "./shared";

export const dynamic = "force-dynamic";

/** Every payment method, active or not, for the admin page. */
export async function GET(request: NextRequest) {
  const gate = requireAdmin(request);
  if ("denied" in gate) return gate.denied;

  const supabase = createAdminClient();
  const { data, error } = await supabase
    .from("payment_methods")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("id", { ascending: true });

  if (error) {
    const message = isMissingTable(error.message) ? MISSING_TABLE_ERROR : error.message;
    return NextResponse.json({ error: message }, { status: 500 });
  }

  return NextResponse.json({ methods: data || [] });
}

/** Adds a payment method. Multipart form, with an optional qr_image file. */
export async function POST(request: NextRequest) {
  const gate = requireAdmin(request);
  if ("denied" in gate) return gate.denied;

  try {
    const form = await request.formData();
    const parsed = readMethodForm(form);
    if ("error" in parsed) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const qr = await uploadQr(form);
    if (qr && "error" in qr) {
      return NextResponse.json({ error: qr.error }, { status: 400 });
    }

    const supabase = createAdminClient();
    const { data, error } = await supabase
      .from("payment_methods")
      .insert({
        ...parsed.fields,
        qr_image_url: qr?.url ?? null,
        qr_image_path: qr?.path ?? null,
      })
      .select("*")
      .single();

    if (error) {
      const message = isMissingTable(error.message) ? MISSING_TABLE_ERROR : error.message;
      return NextResponse.json({ error: message }, { status: 500 });
    }

    return NextResponse.json({ method: data }, { status: 201 });
  } catch (error) {
    console.error("Payment method create error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}
