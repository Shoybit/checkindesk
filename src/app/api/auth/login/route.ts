import { NextResponse } from "next/server";
import { setAdminSessionCookie, verifyAdminCredentials } from "@/lib/auth";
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
    if (typeof phone !== "string" || typeof password !== "string" || !phone.trim() || !password) {
      return NextResponse.json({ error: "Enter your phone number and password." }, { status: 400 });
    }
    if (!(await verifyAdminCredentials(phone.trim(), password))) {
      return NextResponse.json({ error: "Invalid phone number or password." }, { status: 401 });
    }

    const response = NextResponse.json({ ok: true });
    await setAdminSessionCookie(response);
    return response;
  } catch (error) {
    return jsonError(error);
  }
}
