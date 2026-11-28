import { NextResponse } from "next/server";
import { z } from "zod";
import { executeAtomicReset } from "@/lib/storage/server-store";

const ResetBodySchema = z.object({
  mode: z.enum(["revision_only", "full_progress"]),
  confirmPhrase: z.string().optional(),
});

export async function POST(request: Request) {
  try {
    const raw = await request.json();
    const parsed = ResetBodySchema.safeParse(raw);
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid reset request payload" },
        { status: 400 }
      );
    }

    if (
      parsed.data.mode === "full_progress" &&
      parsed.data.confirmPhrase?.trim() !== "RESET"
    ) {
      return NextResponse.json(
        { error: 'Full reset requires exact confirmation phrase "RESET".' },
        { status: 400 }
      );
    }

    const result = await executeAtomicReset(parsed.data.mode);
    return NextResponse.json({ ok: true, ...result });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Atomic reset failed";
    const status = msg.includes("Unauthorized")
      ? 401
      : msg.includes("Forbidden")
        ? 403
        : 500;
    return NextResponse.json({ error: msg }, { status });
  }
}
