import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { jsonError, readJsonBody } from "@/lib/http";
import { addOwnerNote } from "@/lib/store";
import { parseOwnerNoteRequest } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const parsed = parseOwnerNoteRequest(await readJsonBody(request));
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    return NextResponse.json(await addOwnerNote(id, parsed.value.text, parsed.value.entryId, parsed.value.projectName));
  } catch (error) {
    return jsonError(error);
  }
}
