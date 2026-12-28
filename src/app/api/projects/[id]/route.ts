import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/auth";
import { jsonError, readJsonBody } from "@/lib/http";
import { updateAssignedProjectStatus } from "@/lib/store";
import type { AssignedProjectStatus } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  try {
    await requireAdmin();
    const { id } = await context.params;
    const body = await readJsonBody(request);
    if (typeof body !== "object" || body === null) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    const status = (body as Record<string, unknown>).status as AssignedProjectStatus;
    if (status !== "PENDING" && status !== "ACCEPTED" && status !== "DONE") {
      return NextResponse.json({ error: "Pick a valid project status." }, { status: 400 });
    }
    const project = await updateAssignedProjectStatus(id, status);
    return NextResponse.json({ project });
  } catch (error) {
    return jsonError(error);
  }
}
