import { createHash, randomBytes, timingSafeEqual } from "crypto";
import { NextRequest, NextResponse } from "next/server";

// Guests can book without an account. Each booking gets a random access key;
// only its sha256 is stored, and the key itself travels in the guest's
// private link (?t=...) and in an httpOnly cookie on their browser.

export const BOOKING_LINK_DAYS = 60;

export function newAccessKey(): { key: string; hash: string } {
  const key = randomBytes(24).toString("base64url");
  return { key, hash: hashAccessKey(key) };
}

export function hashAccessKey(key: string): string {
  return createHash("sha256").update(key).digest("hex");
}

export function accessCookieName(bookingId: number | string): string {
  return `booking-access-${bookingId}`;
}

// The key from the x-booking-token header, the ?t= query, or the cookie.
export function readAccessKey(
  request: NextRequest,
  bookingId: number | string
): string | null {
  const fromHeader = request.headers.get("x-booking-token");
  const fromQuery = request.nextUrl.searchParams.get("t");
  const fromCookie = request.cookies.get(accessCookieName(bookingId))?.value;
  const key = fromHeader || fromQuery || fromCookie || "";
  return key.length >= 16 && key.length <= 128 ? key : null;
}

export function keyMatches(key: string | null, storedHash: unknown): boolean {
  if (!key || typeof storedHash !== "string" || storedHash.length !== 64) {
    return false;
  }
  const a = Buffer.from(hashAccessKey(key), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

export function setAccessCookie(
  response: NextResponse,
  bookingId: number | string,
  key: string
) {
  response.cookies.set(accessCookieName(bookingId), key, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    maxAge: BOOKING_LINK_DAYS * 24 * 60 * 60,
  });
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Loose on purpose: Philippine and foreign numbers, with spaces or dashes.
export function cleanPhone(value: unknown): string | null {
  const phone = String(value ?? "").trim();
  if (!/^\+?[0-9][0-9\s-]{6,19}$/.test(phone)) return null;
  const digits = phone.replace(/\D/g, "");
  return digits.length >= 7 && digits.length <= 15 ? phone : null;
}
