-- Subha's Study Hub — Additive Migration 003: Smart Spaced-Repetition Revision Engine & Two-Tier Reset
-- Safe & additive only: preserves all existing curriculum, user progress, and Row-Level Security.
-- Run in Supabase SQL Editor on your production project when ready.

-- 1. Track whether a problem attempt originated inside the Revision Center
alter table if exists public.problem_attempts
  add column if not exists is_revision_attempt boolean not null default false;

-- 2. Editable Spaced-Repetition Configuration per owner
create table if not exists public.revision_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  auto_revision_enabled boolean not null default true,
  pause_generation boolean not null default false,
  include_concept_recall boolean not null default true,
  intervals_days integer[] not null default array[1, 3, 7, 14, 30],
  updated_at timestamptz not null default now()
);

-- 3. Persistent Spaced-Repetition Schedule & Auditable Completion History
create table if not exists public.revision_events (
  id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  source_key text not null,
  source_kind text not null check (
    source_kind in ('leetcode_problem', 'roadmap_coding_task', 'nqt_program', 'concept_lesson', 'preseeded_ai')
  ),
  task_id text,
  leetcode_number integer references public.leetcode_problems(leetcode_number) on delete set null,
  title text not null,
  topic text not null,
  difficulty text check (difficulty in ('E', 'M', 'H') or difficulty is null),
  learning_track text not null default 'java_dsa' check (learning_track in ('java_dsa', 'sharpener_ds')),
  original_completion_date date not null,
  original_assistance_level text not null default 'none' check (
    original_assistance_level in ('none', 'hint', 'ai_assisted', 'solution_viewed')
  ),
  revision_number integer not null check (revision_number >= 1),
  due_date date not null,
  status text not null default 'pending' check (status in ('pending', 'completed', 'cancelled')),
  completed_date date,
  outcome text check (
    outcome in ('solved_independently', 'needed_hint', 'needed_ai', 'could_not_solve') or outcome is null
  ),
  notes text not null default '',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, id)
);

-- Guard against scheduling inside the 3-9 Dec 2026 College Examination Break
alter table public.revision_events
  drop constraint if exists chk_revision_not_in_exam_break;
alter table public.revision_events
  add constraint chk_revision_not_in_exam_break
  check (due_date < date '2026-12-03' or due_date > date '2026-12-09');

create index if not exists idx_revision_events_user_due
  on public.revision_events(user_id, status, due_date);
create index if not exists idx_revision_events_source
  on public.revision_events(user_id, source_key);

alter table public.revision_settings enable row level security;
alter table public.revision_events enable row level security;

drop policy if exists "Owner access revision_settings" on public.revision_settings;
create policy "Owner access revision_settings"
  on public.revision_settings for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

drop policy if exists "Owner access revision_events" on public.revision_events;
create policy "Owner access revision_events"
  on public.revision_events for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
