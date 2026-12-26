import { NextResponse } from "next/server";
import { AuthError } from "./auth";
import { StoreError } from "./store";

export function jsonError(error: unknown): NextResponse {
  if (error instanceof AuthError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  if (error instanceof StoreError) {
    return NextResponse.json({ error: error.message }, { status: error.status });
  }
  console.error("[checkindesk] unexpected error:", error);
  return NextResponse.json(
    { error: "Something went wrong on the server. Please try again." },
    { status: 500 },
  );
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    return null;
  }
}
