import { NextResponse } from "next/server";
import { requireReviewerOrAdmin } from "@/lib/auth";
import { jsonError } from "@/lib/http";
import { getReviewerStateForSession } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const session = await requireReviewerOrAdmin();
    return NextResponse.json(await getReviewerStateForSession(session.name), {
      headers: { "Cache-Control": "no-store" },
    });
  } catch (error) {
    return jsonError(error);
  }
}
