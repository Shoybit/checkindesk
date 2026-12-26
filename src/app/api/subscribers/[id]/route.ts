import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { jsonError, readJsonBody } from "@/lib/http";
import { setSubscriberRevoked } from "@/lib/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await readJsonBody(request);
    if (typeof body !== "object" || body === null || typeof (body as { revoked?: unknown }).revoked !== "boolean") {
      return NextResponse.json({ error: "A boolean 'revoked' flag is required." }, { status: 400 });
    }
    const revoked = (body as { revoked: boolean }).revoked;
    const subscriber = await setSubscriberRevoked(id, revoked);
    return NextResponse.json({ subscriber });
  } catch (error) {
    return jsonError(error);
  }
}
