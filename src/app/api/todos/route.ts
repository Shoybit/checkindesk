import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { jsonError, readJsonBody } from "@/lib/http";
import { createFocusTodo } from "@/lib/store";
import { parseFocusTodoRequest } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const parsed = parseFocusTodoRequest(await readJsonBody(request));
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const todo = await createFocusTodo(parsed.value);
    return NextResponse.json({ todo }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
