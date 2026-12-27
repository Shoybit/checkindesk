import { NextResponse } from "next/server";
import { jsonError, readJsonBody } from "@/lib/http";
import { getReviewerState, toggleEntryReaction } from "@/lib/store";
import { parseEntryReactionRequest } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const parsed = parseEntryReactionRequest(await readJsonBody(request));
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }

    const reviewerState = await getReviewerState(token);
    if (!reviewerState) {
      return NextResponse.json({ error: "This reviewer link is invalid or has been revoked." }, { status: 404 });
    }

    const { checkInId, entryId, key, label } = parsed.value;
    return NextResponse.json(
      await toggleEntryReaction(checkInId, entryId, key, label, reviewerState.reviewer.name),
    );
  } catch (error) {
    return jsonError(error);
  }
}
