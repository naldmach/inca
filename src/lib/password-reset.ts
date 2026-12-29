import { createHash } from "crypto";
import jwt from "jsonwebtoken";
import { getJwtSecret } from "./auth";

// Reset links are made by the admin and sent by hand (email, text or
// Messenger), so they last a day rather than the usual hour.
const RESET_LINK_LIFETIME = "24h";
const PURPOSE = "password-reset";

export const MIN_PASSWORD_LENGTH = 8;

/** Subject of the admin message a forgotten-password request creates. */
export const RESET_REQUEST_SUBJECT = "Password reset request";

/**
 * A short fingerprint of the current password hash. It goes inside the link,
 * so the link stops working the moment the password changes. That makes each
 * link single use without a table to track them.
 */
function fingerprint(passwordHash: string): string {
  return createHash("sha256").update(passwordHash).digest("hex").slice(0, 16);
}

export function createResetToken(userId: number, passwordHash: string): string {
  return jwt.sign(
    { sub: String(userId), purpose: PURPOSE, fp: fingerprint(passwordHash) },
    getJwtSecret(),
    { expiresIn: RESET_LINK_LIFETIME }
  );
}

interface ResetClaims {
  sub?: string;
  purpose?: string;
  fp?: string;
}

/** The user id the link is for, or null if the link is bad or expired. */
export function readResetToken(token: string): { userId: number; fp: string } | null {
  const secret = getJwtSecret();
  try {
    const claims = jwt.verify(token, secret) as ResetClaims;
    const userId = Number(claims.sub);
    if (claims.purpose !== PURPOSE || !userId || typeof claims.fp !== "string") {
      return null;
    }
    return { userId, fp: claims.fp };
  } catch {
    return null;
  }
}

export function fingerprintMatches(passwordHash: string, fp: string): boolean {
  return fingerprint(passwordHash) === fp;
}
