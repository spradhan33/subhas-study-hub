import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SEED = json.loads((ROOT / "src" / "data" / "roadmap-seed.json").read_text(encoding="utf-8"))
OUT = ROOT / "supabase" / "migrations" / "002_seed_curriculum.sql"

def sql_str(val):
    if val is None:
        return "NULL"
    return "'" + str(val).replace("'", "''") + "'"

lines = [
    "-- Subha's Study Hub — Master Curriculum Seed (6 Phases, 75 Days, 603 Tasks, 263 LeetCode Problems)",
    "-- Idempotent: safe to re-run with ON CONFLICT DO UPDATE.",
    "BEGIN;",
    "",
]

for ph in SEED["phases"]:
    lines.append(
        f"INSERT INTO public.study_phases (phase_number, title, objective, done_criteria) VALUES "
        f"({ph['phaseNumber']}, {sql_str(ph['title'])}, {sql_str(ph['objective'])}, {sql_str(ph['doneCriteria'])}) "
        f"ON CONFLICT (phase_number) DO UPDATE SET title = EXCLUDED.title, objective = EXCLUDED.objective, done_criteria = EXCLUDED.done_criteria;"
    )

lines.append("")
for d in SEED["days"]:
    lines.append(
        f"INSERT INTO public.productive_study_days (day_number, study_date, original_date, phase_number, title, workload_note) VALUES "
        f"({d['dayNumber']}, {sql_str(d['date'])}, {sql_str(d['originalDate'])}, {d['phase']}, {sql_str(d['title'])}, {sql_str(d['workloadNote'])}) "
        f"ON CONFLICT (day_number) DO UPDATE SET study_date = EXCLUDED.study_date, title = EXCLUDED.title, workload_note = EXCLUDED.workload_note;"
    )

lines.append("")
for d in SEED["days"]:
    for t in d["items"]:
        lines.append(
            f"INSERT INTO public.tasks (id, day_number, original_day_number, original_date, original_item_index, is_rescheduled, reschedule_reason, category_code, task_type, title, difficulty, topic, phase_number, source_ref, estimated_minutes) VALUES "
            f"({sql_str(t['id'])}, {t['currentDayNumber']}, {t['originalDayNumber']}, {sql_str(t['originalDate'])}, {t['originalItemIndex']}, "
            f"{'TRUE' if t['isRescheduled'] else 'FALSE'}, {sql_str(t['rescheduleReason'])}, {sql_str(t['categoryCode'])}, {sql_str(t['taskType'])}, "
            f"{sql_str(t['title'])}, {sql_str(t['difficulty'])}, {sql_str(t['topic'])}, {t['phase']}, {sql_str(t['sourceRef'])}, {t['estimatedMinutes']}) "
            f"ON CONFLICT (id) DO UPDATE SET day_number = EXCLUDED.day_number, title = EXCLUDED.title, estimated_minutes = EXCLUDED.estimated_minutes;"
        )

lines.append("")
for p in SEED["problems"]:
    lines.append(
        f"INSERT INTO public.leetcode_problems (leetcode_number, title, difficulty, topic, phase_number, source_ref, first_seen_day, is_preseeded_ai_assisted, url) VALUES "
        f"({p['leetcodeNumber']}, {sql_str(p['title'])}, {sql_str(p['difficulty'])}, {sql_str(p['topic'])}, {p['phase']}, {sql_str(p['sourceRef'])}, {p['firstSeenDay']}, "
        f"{'TRUE' if p['isPreseededAiAssisted'] else 'FALSE'}, {sql_str(p['url'])}) "
        f"ON CONFLICT (leetcode_number) DO UPDATE SET title = EXCLUDED.title, topic = EXCLUDED.topic, is_preseeded_ai_assisted = EXCLUDED.is_preseeded_ai_assisted;"
    )

lines.append("")
lines.append("COMMIT;")
OUT.write_text("\n".join(lines) + "\n", encoding="utf-8")
print(f"Generated {OUT} ({len(lines)} lines)")
