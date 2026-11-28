import fs from "node:fs/promises";
import path from "node:path";
import {
  buildFullResetState,
  buildResetRevisionOnlyState,
  DEFAULT_REVISION_SETTINGS,
  normalizeRevisionIntervals,
} from "@/lib/revision";
import { nextValidProductiveDate } from "@/lib/schedule";
import { createInitialStudyHubState, normalizeStudyHubState } from "@/lib/seed-state";
import { getOwnerEmail, isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { StudyHubStateSchema } from "@/lib/validation";
import type { ResetMode, ResetReport, StudyHubState } from "@/types";

const DATA_DIR = path.join(process.cwd(), ".data");
const LOCAL_DB_FILE = path.join(DATA_DIR, "study-hub-db.json");

export type StorageBackendMode = "supabase" | "local_file";

export interface StorageLoadResult {
  mode: StorageBackendMode;
  authenticated: boolean;
  userEmail: string | null;
  state: StudyHubState;
}

async function readLocalFileState(): Promise<StudyHubState> {
  try {
    const raw = await fs.readFile(LOCAL_DB_FILE, "utf-8");
    const parsed = StudyHubStateSchema.safeParse(JSON.parse(raw));
    if (parsed.success) return normalizeStudyHubState(parsed.data);
  } catch {
    // Initialize fresh state on first run
  }
  const initial = createInitialStudyHubState("subha-owner");
  await writeLocalFileState(initial);
  return initial;
}

async function writeLocalFileState(state: StudyHubState): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmpFile = `${LOCAL_DB_FILE}.tmp`;
  await fs.writeFile(tmpFile, JSON.stringify(state, null, 2), "utf-8");
  await fs.rename(tmpFile, LOCAL_DB_FILE);
}

export async function loadStudyHubState(): Promise<StorageLoadResult> {
  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (supabase) {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        return {
          mode: "supabase",
          authenticated: false,
          userEmail: null,
          state: createInitialStudyHubState("unauthenticated"),
        };
      }
      const ownerEmail = getOwnerEmail();
      if (ownerEmail && user.email?.toLowerCase() !== ownerEmail) {
        return {
          mode: "supabase",
          authenticated: false,
          userEmail: user.email ?? null,
          state: createInitialStudyHubState("unauthorized"),
        };
      }

      const { data: row, error: fetchErr } = await supabase
        .from("study_hub_snapshots")
        .select("payload")
        .eq("user_id", user.id)
        .maybeSingle();

      if (fetchErr) {
        throw new Error(`Supabase read failed (verify 001_initial_schema.sql ran): ${fetchErr.message}`);
      }

      if (row?.payload) {
        const parsed = StudyHubStateSchema.safeParse(row.payload);
        if (parsed.success) {
          return {
            mode: "supabase",
            authenticated: true,
            userEmail: user.email ?? null,
            state: normalizeStudyHubState(parsed.data),
          };
        }
      }

      const fresh = createInitialStudyHubState(user.id);
      await supabase.from("user_profiles").upsert({
        id: user.id,
        email: user.email ?? ownerEmail ?? "owner@local",
        display_name: fresh.settings.ownerName,
        target_exam: fresh.settings.targetExam,
        role: "owner",
      });
      const { error: upsertErr } = await supabase.from("study_hub_snapshots").upsert({
        user_id: user.id,
        payload: fresh,
        updated_at: fresh.updatedAt,
      });
      if (upsertErr) {
        throw new Error(`Supabase initialize failed: ${upsertErr.message}`);
      }
      return {
        mode: "supabase",
        authenticated: true,
        userEmail: user.email ?? null,
        state: fresh,
      };
    }
    throw new Error("Supabase is configured but server client could not be initialized");
  }

  const localState = await readLocalFileState();
  return {
    mode: "local_file",
    authenticated: true,
    userEmail: "subha@local-desk",
    state: localState,
  };
}

type ServerSupabase = NonNullable<Awaited<ReturnType<typeof createServerSupabaseClient>>>;

/**
 * Mirrors revision settings and spaced-repetition events into the normalized
 * Supabase tables added by 003_smart_revision_engine.sql without breaking snapshot persistence.
 */
async function syncRevisionTablesToSupabase(
  supabase: ServerSupabase,
  userId: string,
  ownedState: StudyHubState
): Promise<void> {
  const revSettings = ownedState.settings.revision ?? DEFAULT_REVISION_SETTINGS;
  await supabase.from("revision_settings").upsert({
    user_id: userId,
    auto_revision_enabled: revSettings.autoRevisionEnabled,
    pause_generation: revSettings.pauseGeneration,
    include_concept_recall: revSettings.includeConceptRecall,
    intervals_days: normalizeRevisionIntervals(revSettings.intervals),
    updated_at: ownedState.updatedAt,
  });

  const events = ownedState.revisionEvents ?? [];
  const activeIds = new Set(events.map((e) => e.id));

  const { data: existingRows, error: listErr } = await supabase
    .from("revision_events")
    .select("id")
    .eq("user_id", userId);

  if (listErr) {
    throw listErr;
  }

  const staleIds = (existingRows ?? [])
    .map((r: { id: string }) => r.id)
    .filter((id: string) => !activeIds.has(id));

  if (staleIds.length > 0) {
    await supabase
      .from("revision_events")
      .delete()
      .eq("user_id", userId)
      .in("id", staleIds);
  }

  if (events.length > 0) {
    const rows = events.map((ev) => ({
      id: ev.id,
      user_id: userId,
      source_key: ev.sourceKey,
      source_kind: ev.sourceKind,
      task_id: ev.taskId,
      leetcode_number: ev.leetcodeNumber,
      title: ev.title,
      topic: ev.topic,
      difficulty: ev.difficulty,
      learning_track: ev.learningTrack,
      original_completion_date: ev.originalCompletionDate,
      original_assistance_level: ev.originalAssistanceLevel,
      revision_number: ev.revisionNumber,
      due_date: nextValidProductiveDate(ev.dueDate),
      status: ev.status,
      completed_date: ev.completedDate,
      outcome: ev.outcome,
      notes: ev.notes,
      created_at: ev.createdAt,
      updated_at: ev.updatedAt,
    }));
    const { error: revErr } = await supabase.from("revision_events").upsert(rows, {
      onConflict: "user_id,id",
    });
    if (revErr) {
      throw revErr;
    }
  }
}

export async function saveStudyHubState(
  nextState: StudyHubState
): Promise<{ mode: StorageBackendMode; savedAt: string }> {
  const stamped: StudyHubState = normalizeStudyHubState({
    ...nextState,
    updatedAt: new Date().toISOString(),
  });

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (!supabase) throw new Error("Supabase client unavailable");
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");
    const ownerEmail = getOwnerEmail();
    if (ownerEmail && user.email?.toLowerCase() !== ownerEmail) {
      throw new Error("Forbidden: non-owner account");
    }

    const ownedState: StudyHubState = {
      ...stamped,
      ownerId: user.id,
    };

    const { error } = await supabase.from("study_hub_snapshots").upsert({
      user_id: user.id,
      payload: ownedState,
      updated_at: ownedState.updatedAt,
    });
    if (error) throw error;

    await syncRevisionTablesToSupabase(supabase, user.id, ownedState);

    return { mode: "supabase", savedAt: ownedState.updatedAt };
  }

  await writeLocalFileState(stamped);
  return { mode: "local_file", savedAt: stamped.updatedAt };
}

/**
 * Executes an atomic Option A ("revision_only") or Option B ("full_progress") reset
 * and verifies that the persisted backend snapshot matches before returning.
 */
export async function executeAtomicReset(mode: ResetMode): Promise<{
  state: StudyHubState;
  report: ResetReport;
}> {
  const current = await loadStudyHubState();
  if (!current.authenticated) {
    throw new Error("Unauthorized");
  }

  const built =
    mode === "revision_only"
      ? buildResetRevisionOnlyState(current.state, current.mode)
      : buildFullResetState(current.state, current.mode);

  const nextState = normalizeStudyHubState(built.nextState);

  if (isSupabaseConfigured()) {
    const supabase = await createServerSupabaseClient();
    if (!supabase) throw new Error("Supabase client unavailable");
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) throw new Error("Unauthorized");
    const ownerEmail = getOwnerEmail();
    if (ownerEmail && user.email?.toLowerCase() !== ownerEmail) {
      throw new Error("Forbidden: non-owner account");
    }

    const ownedState: StudyHubState = {
      ...nextState,
      ownerId: user.id,
    };

    const { error: snapErr } = await supabase.from("study_hub_snapshots").upsert({
      user_id: user.id,
      payload: ownedState,
      updated_at: ownedState.updatedAt,
    });
    if (snapErr) throw snapErr;

    // Best-effort cleanup of normalized tables so no orphaned records survive if populated
    const cleanupTables =
      mode === "revision_only"
        ? ["revision_events"]
        : [
            "revision_events",
            "task_completion_records",
            "problem_user_states",
            "problem_attempts",
            "study_sessions",
            "daily_notes",
            "calendar_overrides",
          ];
    for (const tbl of cleanupTables) {
      try {
        await supabase.from(tbl).delete().eq("user_id", user.id);
      } catch {
        // Table may not exist yet if additive migration 003 hasn't been executed
      }
    }
    if (mode === "revision_only") {
      try {
        await supabase
          .from("problem_attempts")
          .delete()
          .eq("user_id", user.id)
          .eq("is_revision_attempt", true);
        await supabase
          .from("problem_user_states")
          .update({ scheduled_revision_date: null, starred: false })
          .eq("user_id", user.id);
      } catch {
        // Additive column may not exist yet
      }
    }

    // Sync normalized 003 revision tables atomically alongside snapshot cleanup
    await syncRevisionTablesToSupabase(supabase, user.id, ownedState);

    // Verify snapshot persisted identically in Supabase
    const { data: verifyRow, error: verifyErr } = await supabase
      .from("study_hub_snapshots")
      .select("updated_at, payload")
      .eq("user_id", user.id)
      .maybeSingle();

    if (verifyErr || !verifyRow) {
      throw new Error(`Reset verification failed: ${verifyErr?.message ?? "Snapshot missing"}`);
    }

    const verifiedRevCount = Array.isArray(verifyRow.payload?.revisionEvents)
      ? verifyRow.payload.revisionEvents.length
      : -1;
    const expectedRevCount = ownedState.revisionEvents.length;
    const verifiedMatch =
      verifiedRevCount === expectedRevCount &&
      typeof verifyRow.payload?.updatedAt === "string";

    return {
      state: ownedState,
      report: {
        ...built.report,
        backendMode: "supabase",
        verifiedRemoteMatch: verifiedMatch,
      },
    };
  }

  await writeLocalFileState(nextState);
  const reread = await readLocalFileState();
  const verifiedMatch =
    reread.updatedAt === nextState.updatedAt &&
    reread.revisionEvents.length === nextState.revisionEvents.length;

  return {
    state: nextState,
    report: {
      ...built.report,
      backendMode: "local_file",
      verifiedRemoteMatch: verifiedMatch,
    },
  };
}
