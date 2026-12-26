import { NextResponse } from "next/server";
import {
  hashPassword,
  requireAdmin,
  setAdminSessionCookie,
  verifyCurrentAdminPassword,
} from "@/lib/auth";
import { jsonError, readJsonBody } from "@/lib/http";
import { setAdminPasswordHash } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const body = await readJsonBody(request);
    if (typeof body !== "object" || body === null) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    const { currentPassword, newPassword } = body as { currentPassword?: unknown; newPassword?: unknown };
    if (typeof currentPassword !== "string" || typeof newPassword !== "string") {
      return NextResponse.json({ error: "Enter your current and new password." }, { status: 400 });
    }
    if (!(await verifyCurrentAdminPassword(currentPassword))) {
      return NextResponse.json({ error: "Current password is incorrect." }, { status: 401 });
    }
    if (newPassword.length < 8 || newPassword.length > 128) {
      return NextResponse.json({ error: "New password must be between 8 and 128 characters." }, { status: 400 });
    }
    if (newPassword === currentPassword) {
      return NextResponse.json({ error: "Choose a different password from your current one." }, { status: 400 });
    }

    await setAdminPasswordHash(hashPassword(newPassword), new Date().toISOString());
    // Refresh the caller's cookie with the new session version; older sessions are invalidated.
    const response = NextResponse.json({ ok: true });
    await setAdminSessionCookie(response);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
