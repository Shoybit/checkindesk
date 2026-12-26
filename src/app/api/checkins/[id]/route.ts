import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { jsonError, readJsonBody } from "@/lib/http";
import { deleteCheckIn, saveCheckIn } from "@/lib/store";
import { parseSaveCheckInRequest } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Update an existing check-in by id. Same-date edits never conflict with themselves. */
export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await readJsonBody(request);
    const parsed = parseSaveCheckInRequest({
      ...(typeof body === "object" && body !== null ? body : {}),
      id,
    });
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const result = await saveCheckIn({ ...parsed.value, id });
    return NextResponse.json(result, { status: 200 });
  } catch (error) {
    return jsonError(error);
  }
}

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    await deleteCheckIn(id);
    return NextResponse.json({ ok: true });
  } catch (error) {
    return jsonError(error);
  }
}
