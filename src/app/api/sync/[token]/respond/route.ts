import { NextResponse } from "next/server";
import { jsonError, readJsonBody } from "@/lib/http";
import { respondAsReviewer } from "@/lib/store";
import { parseReviewRespondRequest } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const body = await readJsonBody(request);
    const parsed = parseReviewRespondRequest(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const result = await respondAsReviewer(token, parsed.value);
    return NextResponse.json(result);
  } catch (error) {
    return jsonError(error);
  }
}
