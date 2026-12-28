import { NextResponse } from "next/server";
import { requireReviewerOrAdmin } from "@/lib/auth";
import { jsonError, readJsonBody } from "@/lib/http";
import { addAssignedProjectForReviewer } from "@/lib/store";
import type { AssignedProjectPriority } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  try {
    const session = await requireReviewerOrAdmin();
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

    const project = await addAssignedProjectForReviewer(session.name, {
      title,
      ...(description ? { description } : {}),
      ...(priority ? { priority } : {}),
    });
    return NextResponse.json({ project }, { status: 201 });
  } catch (error) {
    return jsonError(error);
  }
}
