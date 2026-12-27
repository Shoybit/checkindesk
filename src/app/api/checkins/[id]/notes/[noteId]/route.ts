import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { toggleNoteResolved } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(_request: Request, context: { params: Promise<{ id: string; noteId: string }> }) {
  try {
    await requireAdmin();
    const { id, noteId } = await context.params;
    return NextResponse.json(await toggleNoteResolved(id, noteId));
  } catch (error) {
    return jsonError(error);
  }
}
