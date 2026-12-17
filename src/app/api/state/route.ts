import { NextResponse } from "next/server";
import { normalizeStudyHubState } from "@/lib/seed-state";
import { loadStudyHubState, saveStudyHubState } from "@/lib/storage/server-store";
import { StudyHubStateSchema } from "@/lib/validation";

export async function GET() {
  try {
    const res = await loadStudyHubState();
    if (!res.authenticated) {
      return NextResponse.json({ error: "Authentication required" }, { status: 401 });
    }
    return NextResponse.json(res);
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to load state";
    const isTimeout =
      msg.toLowerCase().includes("abort") || msg.toLowerCase().includes("timeout");
    return NextResponse.json({ error: msg }, { status: isTimeout ? 503 : 500 });
  }
}

export async function PUT(request: Request) {
  try {
    const body = await request.json();
    const parsed = StudyHubStateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid study state payload", details: parsed.error.flatten() },
        { status: 400 }
      );
    }
    const result = await saveStudyHubState(normalizeStudyHubState(parsed.data));
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to save state";
    const status = msg.includes("Unauthorized") ? 401 : msg.includes("Forbidden") ? 403 : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
