import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { jsonError, readJsonBody } from "@/lib/http";
import { addSubscriber } from "@/lib/store";
import { parseSubscriberInput } from "@/lib/validation";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    await requireAdmin();
    const body = await readJsonBody(request);
    const parsed = parseSubscriberInput(body);
    if (!parsed.ok) {
      return NextResponse.json({ error: parsed.error }, { status: 400 });
    }
    const subscriber = await addSubscriber(parsed.value.name, parsed.value.role);
    return NextResponse.json({ subscriber }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
