import { NextRequest, NextResponse } from "next/server";
import { verifyToken } from "./auth";

// Shared admin gate for route handlers. Returns a response to send back when
// the caller isn't a signed-in admin, or the decoded token when they are.
export function requireAdmin(request: NextRequest) {
  const token = request.cookies.get("auth-token")?.value;
  if (!token) {
    return {
      denied: NextResponse.json({ error: "Unauthorized" }, { status: 401 }),
    } as const;
  }

  const decoded = verifyToken(token);
  if (!decoded) {
    return {
      denied: NextResponse.json({ error: "Invalid token" }, { status: 401 }),
    } as const;
  }

  if (decoded.role !== "admin") {
    return {
      denied: NextResponse.json({ error: "Forbidden" }, { status: 403 }),
    } as const;
  }

  return { decoded } as const;
}
