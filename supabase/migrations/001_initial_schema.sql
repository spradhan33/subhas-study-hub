-- Subha's Study Hub — Supabase PostgreSQL Schema (Personal + Future Multi-User Extensible)
-- Run via Supabase SQL Editor or `supabase db push`.
-- All user-owned tables include `user_id uuid references auth.users(id)` and strict RLS policies.

create extension if not exists "pgcrypto";

-- 1. User Profiles & Settings (single owner by default, extensible to multi-user)
create table if not exists public.user_profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  display_name text not null default 'Subha',
  target_exam text not null default 'TCS NQT Prime + Placement Prep',
  role text not null default 'owner' check (role in ('owner', 'student', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_settings (
  user_id uuid primary key references auth.users(id) on delete cascade,
  theme text not null default 'dark' check (theme in ('dark', 'light')),
  rollover_hour integer not null default 4 check (rollover_hour between 0 and 8),
  daily_dsa_hours_target numeric(4,2) not null default 5.0,
  sharpener_weekly_target_hours numeric(4,2) not null default 7.0,
  pomodoro_work_minutes integer not null default 50,
  pomodoro_break_minutes integer not null default 10,
  backup_reminder_enabled boolean not null default true,
  last_backup_export_at timestamptz,
  sharpener_schedule jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- 2. Study Hub State Snapshot + Normalized Relational Tables
create table if not exists public.study_phases (
  id serial primary key,
  phase_number integer not null unique,
  title text not null,
  objective text not null,
  done_criteria text not null
);

create table if not exists public.productive_study_days (
  id serial primary key,
  day_number integer not null unique check (day_number between 1 and 75),
  study_date date not null unique,
  original_date date not null,
  phase_number integer not null references public.study_phases(phase_number),
  title text not null,
  workload_note text
);

create table if not exists public.tasks (
  id text primary key,
  day_number integer not null references public.productive_study_days(day_number),
  original_day_number integer not null,
  original_date date not null,
  original_item_index integer not null,
  is_rescheduled boolean not null default false,
  reschedule_reason text,
  category_code text not null,
  task_type text not null,
  title text not null,
  difficulty text,
  topic text not null,
  phase_number integer not null,
  source_ref text,
  estimated_minutes integer not null default 30
);

create table if not exists public.task_completion_records (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  task_id text not null references public.tasks(id) on delete cascade,
  status text not null default 'pending' check (status in ('pending','in_progress','completed','skipped','rescheduled')),
  assigned_day_number integer not null,
  assigned_date date not null,
  reschedule_reason text,
  actual_minutes integer not null default 0,
  updated_at timestamptz not null default now(),
  unique (user_id, task_id)
);

-- 3. LeetCode Problem Catalog, User Status & Strict Attempt History
create table if not exists public.leetcode_problems (
  leetcode_number integer primary key,
  title text not null,
  difficulty text not null check (difficulty in ('E','M','H')),
  topic text not null,
  phase_number integer not null,
  source_ref text,
  first_seen_day integer,
  is_preseeded_ai_assisted boolean not null default false,
  url text
);

create table if not exists public.problem_user_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  leetcode_number integer not null references public.leetcode_problems(leetcode_number) on delete cascade,
  status text not null default 'not_started' check (status in (
    'not_started','attempted','ai_assisted','accepted_independently','independently_mastered','needs_revision'
  )),
  starred boolean not null default false,
  scheduled_revision_date date,
  updated_at timestamptz not null default now(),
  unique (user_id, leetcode_number)
);

create table if not exists public.problem_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  leetcode_number integer not null references public.leetcode_problems(leetcode_number) on delete cascade,
  attempt_date date not null,
  result text not null check (result in ('accepted','partial','failed')),
  assistance_level text not null check (assistance_level in ('none','hint','ai_assisted','solution_viewed')),
  time_spent_minutes integer not null default 0,
  notes text not null default '',
  created_at timestamptz not null default now()
);

-- 4. Sharpener Data Science Track (Independent & Editable)
create table if not exists public.course_modules (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  track text not null default 'sharpener_ds',
  title text not null,
  description text not null default '',
  order_index integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.course_lessons (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  module_id uuid not null references public.course_modules(id) on delete cascade,
  title text not null,
  resource_url text not null default '',
  estimated_minutes integer not null default 45,
  actual_minutes integer not null default 0,
  status text not null default 'pending' check (status in ('pending','in_progress','completed','skipped','rescheduled')),
  scheduled_date date,
  notes text not null default '',
  updated_at timestamptz not null default now()
);

create table if not exists public.course_assignments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  module_id uuid not null references public.course_modules(id) on delete cascade,
  title text not null,
  kind text not null default 'assignment' check (kind in ('assignment','project')),
  resource_url text not null default '',
  due_date date,
  estimated_minutes integer not null default 60,
  actual_minutes integer not null default 0,
  status text not null default 'pending' check (status in ('pending','in_progress','completed','skipped','rescheduled')),
  notes text not null default '',
  updated_at timestamptz not null default now()
);

-- 5. Study / Timer Sessions, Daily Notes, Calendar Overrides & State Document
create table if not exists public.study_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  track text not null check (track in ('java_dsa','sharpener_ds')),
  task_id text,
  task_title text,
  day_number integer,
  session_date date not null,
  started_at timestamptz not null,
  ended_at timestamptz not null,
  duration_minutes integer not null check (duration_minutes >= 0),
  mode text not null default 'pomodoro' check (mode in ('pomodoro','custom','stopwatch')),
  notes text not null default ''
);

create table if not exists public.daily_notes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  day_number integer not null,
  note_date date not null,
  content text not null default '',
  error_log text not null default '',
  updated_at timestamptz not null default now(),
  unique (user_id, day_number)
);

create table if not exists public.calendar_overrides (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  event_date date not null,
  title text not null,
  track text not null check (track in ('java_dsa','sharpener_ds','review','note')),
  planned_minutes integer not null default 30,
  notes text not null default ''
);

-- Unified atomic snapshot table for fast hydration & cross-device sync
create table if not exists public.study_hub_snapshots (
  user_id uuid primary key references auth.users(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

-- Indexes
create index if not exists idx_task_completion_user on public.task_completion_records(user_id, assigned_day_number);
create index if not exists idx_problem_attempts_user on public.problem_attempts(user_id, leetcode_number, attempt_date);
create index if not exists idx_study_sessions_user on public.study_sessions(user_id, session_date);
create index if not exists idx_calendar_overrides_user on public.calendar_overrides(user_id, event_date);

-- Row-Level Security (Strict Owner Isolation)
alter table public.user_profiles enable row level security;
alter table public.user_settings enable row level security;
alter table public.task_completion_records enable row level security;
alter table public.problem_user_states enable row level security;
alter table public.problem_attempts enable row level security;
alter table public.course_modules enable row level security;
alter table public.course_lessons enable row level security;
alter table public.course_assignments enable row level security;
alter table public.study_sessions enable row level security;
alter table public.daily_notes enable row level security;
alter table public.calendar_overrides enable row level security;
alter table public.study_hub_snapshots enable row level security;

-- Shared master curriculum tables are readable by authenticated owner
alter table public.study_phases enable row level security;
alter table public.productive_study_days enable row level security;
alter table public.tasks enable row level security;
alter table public.leetcode_problems enable row level security;

create policy "Master curriculum readable" on public.study_phases for select to authenticated using (true);
create policy "Master days readable" on public.productive_study_days for select to authenticated using (true);
create policy "Master tasks readable" on public.tasks for select to authenticated using (true);
create policy "Master problems readable" on public.leetcode_problems for select to authenticated using (true);

create policy "Owner access profile" on public.user_profiles for all using (auth.uid() = id) with check (auth.uid() = id);
create policy "Owner access settings" on public.user_settings for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Owner access task_completion" on public.task_completion_records for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Owner access problem_states" on public.problem_user_states for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Owner access problem_attempts" on public.problem_attempts for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Owner access course_modules" on public.course_modules for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Owner access course_lessons" on public.course_lessons for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Owner access course_assignments" on public.course_assignments for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Owner access study_sessions" on public.study_sessions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Owner access daily_notes" on public.daily_notes for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Owner access calendar_overrides" on public.calendar_overrides for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Owner access snapshot" on public.study_hub_snapshots for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
