import { NextResponse } from "next/server";
import {
  setSessionCookie,
  verifyAdminCredentials,
  verifyReviewerCredentials,
} from "@/lib/auth";
import { jsonError, readJsonBody } from "@/lib/http";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const body = await readJsonBody(request);
    if (typeof body !== "object" || body === null) {
      return NextResponse.json({ error: "Enter your phone number and password." }, { status: 400 });
    }
    const { phone, password } = body as { phone?: unknown; password?: unknown };
    if (typeof phone !== "string" || typeof password !== "string" || !phone.trim() || !password.trim()) {
      return NextResponse.json({ error: "Enter your phone number and password." }, { status: 400 });
    }

    const trimmedPhone = phone.trim();
    const trimmedPassword = password.trim();
    if (await verifyAdminCredentials(trimmedPhone, trimmedPassword)) {
      const response = NextResponse.json({ ok: true, role: "ADMIN", redirectTo: "/" });
      await setSessionCookie(response, "ADMIN");
      return response;
    }

    if (verifyReviewerCredentials(trimmedPhone, trimmedPassword)) {
      const response = NextResponse.json({ ok: true, role: "REVIEWER", redirectTo: "/review" });
      await setSessionCookie(response, "REVIEWER");
      return response;
    }

    return NextResponse.json({ error: "Invalid phone number or password." }, { status: 401 });
  } catch (error) {
    return jsonError(error);
  }
}
