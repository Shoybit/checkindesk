import { NextResponse } from "next/server";
import { requireReviewerOrAdmin } from "@/lib/auth";
import { jsonError, readJsonBody } from "@/lib/http";
import { toggleEntryReaction } from "@/lib/store";
import { parseEntryReactionRequest } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const session = await requireReviewerOrAdmin();
    const parsed = parseEntryReactionRequest(await readJsonBody(request));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });

    const { checkInId, entryId, key, label } = parsed.value;
    return NextResponse.json(await toggleEntryReaction(checkInId, entryId, key, label, session.name));
  } catch (error) {
    return jsonError(error);
  }
}
