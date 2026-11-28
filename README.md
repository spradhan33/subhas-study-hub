# Subha's Study Hub

Personal placement preparation platform built as an installable Progressive Web App (PWA) with a Late-Night Study Logbook design system.

## Features

- **Personalised Homepage (`/`)**: Preparation status, 75-day Java + DSA progress, Sharpener Data Science progress, countdown to 17 Feb 2027, today's targets, and one-click PWA install.
- **Overview Dashboard (`/dashboard`)**: Key metrics, 75-day bottom-up `ProductiveDayCell` progress matrix, today's checklist preview, weekly summary, overdue recovery, and integrated study timer.
- **Today's Study Workspace (`/today`)**: Sigma 9.0 video sections, Apna/Striver LeetCode problems, TCS NQT full-program exercises, revision tasks, Sharpener DS schedule, task status controls, missed-task recovery, Pomodoro/Stopwatch timer, daily notes, error log, and Night Report export.
- **Complete 75-Day Roadmap (`/roadmap`)**: All 6 phases preserved from `TCS NQT Prime plan_ 17 Nov to 31 Jan (1).html`, mapped strictly onto 28 Nov 2026 – 17 Feb 2027 with the 3–9 Dec 2026 `COLLEGE EXAMINATION BREAK — NO STUDY ACTIVITIES` clearly isolated, plus collapsible Archived Aptitude & Verbal vault.
- **LeetCode Tracker (`/leetcode`) & Revision Center (`/revision`)**: 263 roadmap problems + 11 pre-seeded AI-assisted problems (`#7, #9, #1281, #2520, #412, #509, #326, #118, #119, #1572, #1295`), attempt logger, and strict **Independently Mastered** enforcement (requires 2 independent solves >= 3 calendar days apart).
- **Sharpener Data Science (`/sharpener`)**: Editable modules, lessons, resource links, assignments, project milestones, and flexible Mon/Tue/Thu/Fri/Sat schedule.
- **Interactive Calendar (`/calendar`) & Analytics (`/analytics`)**: Custom SVG weekly productivity, LeetCode donut, cumulative progress, study consistency heatmap, and session history derived solely from real saved records.
- **Settings, Backup & Legacy Migration (`/settings`)**: JSON export/import with Zod validation, legacy `nqt26` localStorage JSON migration, and theme toggle.

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`.

Without Supabase environment variables, the app persists all progress automatically to `.data/study-hub-db.json` (Local Persistent Mode) plus browser cache.

## Production Deployment (Vercel + Supabase)

1. **Create a Supabase project**:
   - Run `supabase/migrations/001_initial_schema.sql` then `supabase/migrations/002_seed_curriculum.sql` in the Supabase SQL Editor.
   - In **Authentication -> Providers -> Email**, disable public sign-ups (`Allow new users to sign up` = OFF).
   - Create your single private owner account under **Authentication -> Users -> Add user**.
2. **Deploy to Vercel**:
   - Connect this repository to Vercel.
   - Set Environment Variables in Vercel Project Settings:
     - `NEXT_PUBLIC_SUPABASE_URL`
     - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (or legacy `NEXT_PUBLIC_SUPABASE_ANON_KEY`)
     - `OWNER_EMAIL` (your Supabase owner email)
     - Never expose a Supabase secret key (`sb_secret_*`) or service-role key to browser code.
3. **Install as a Desktop / Mobile App (PWA)**:
   - Open the HTTPS Vercel URL in Edge or Chrome on Windows -> click the **Install App** button (or address-bar Install icon) to pin **Subha's Study Hub** as a standalone desktop app.
   - On Android Chrome or iOS Safari, choose **Add to Home Screen**.

## Verification Commands

```bash
npm test
npm run lint
npm run build
```
