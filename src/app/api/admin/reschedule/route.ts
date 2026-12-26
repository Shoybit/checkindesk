import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { jsonError, readJsonBody } from "@/lib/http";
import { respondAsAdmin } from "@/lib/store";
import { parseAdminRescheduleRequest } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const body = await readJsonBody(request);
    const parsed = parseAdminRescheduleRequest(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    return NextResponse.json(await respondAsAdmin(parsed.value));
  } catch (error) {
    return jsonError(error);
  }
}
