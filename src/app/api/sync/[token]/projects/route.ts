import { NextResponse } from "next/server";
import { jsonError, readJsonBody } from "@/lib/http";
import { addAssignedProject } from "@/lib/store";
import type { AssignedProjectPriority } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request, context: { params: Promise<{ token: string }> }) {
  try {
    const { token } = await context.params;
    const body = await readJsonBody(request);
    if (typeof body !== "object" || body === null) {
      return NextResponse.json({ error: "Invalid request body." }, { status: 400 });
    }
    const input = body as Record<string, unknown>;

    const title = typeof input.title === "string" ? input.title.trim().slice(0, 120) : "";
    if (!title) return NextResponse.json({ error: "Enter a project title." }, { status: 400 });
    const description =
      typeof input.description === "string" ? input.description.trim().slice(0, 500) : undefined;
    const priority =
      input.priority === "LOW" || input.priority === "MEDIUM" || input.priority === "HIGH"
        ? (input.priority as AssignedProjectPriority)
        : undefined;

    const project = await addAssignedProject(token, {
      title,
      ...(description ? { description } : {}),
      ...(priority ? { priority } : {}),
    });
    return NextResponse.json({ project }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
