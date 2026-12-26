import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { jsonError, readJsonBody } from "@/lib/http";
import { patchEntry } from "@/lib/store";
import { parseEntryPatchRequest } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string; entryId: string }> },
) {
  try {
    await requireAdmin();
    const { id, entryId } = await context.params;
    const body = await readJsonBody(request);
    if (typeof body !== "object" || body === null) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    const parsed = parseEntryPatchRequest({ ...body, checkInId: id, entryId });
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    return NextResponse.json(await patchEntry(parsed.value));
  } catch (error) {
    return jsonError(error);
  }
}
