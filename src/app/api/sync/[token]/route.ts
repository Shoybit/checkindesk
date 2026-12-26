import { NextResponse } from "next/server";
import { jsonError } from "@/lib/http";
import { getReviewerState } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const state = await getReviewerState(token);
    if (!state) {
      return NextResponse.json({ error: "This reviewer link is invalid or has been revoked." }, { status: 404 });
    }
    return NextResponse.json(state, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    return jsonError(error);
  }
}
