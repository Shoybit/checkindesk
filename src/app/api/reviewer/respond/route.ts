import { NextResponse } from "next/server";
import { requireReviewerOrAdmin } from "@/lib/auth";
import { jsonError, readJsonBody } from "@/lib/http";
import { respondAsReviewer } from "@/lib/store";
import { parseReviewRespondRequest } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const session = await requireReviewerOrAdmin();
    const parsed = parseReviewRespondRequest(await readJsonBody(request));
    if (!parsed.ok) return NextResponse.json({ error: parsed.error }, { status: 400 });
    const result = await respondAsReviewer("", parsed.value, {
      id: `session-${session.role.toLowerCase()}`,
      name: session.name,
      role: "Boss",
    });
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
