import fs from "node:fs/promises";
import path from "node:path";
import { createInitialStudyHubState } from "@/lib/seed-state";
import { getOwnerEmail, isSupabaseConfigured } from "@/lib/supabase/config";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { StudyHubStateSchema } from "@/lib/validation";
import type { StudyHubState } from "@/types";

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
    if (parsed.success) return parsed.data;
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
            state: parsed.data,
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

export async function saveStudyHubState(
  nextState: StudyHubState
): Promise<{ mode: StorageBackendMode; savedAt: string }> {
  const stamped: StudyHubState = {
    ...nextState,
    updatedAt: new Date().toISOString(),
  };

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
    return { mode: "supabase", savedAt: ownedState.updatedAt };
  }

  await writeLocalFileState(stamped);
  return { mode: "local_file", savedAt: stamped.updatedAt };
}
