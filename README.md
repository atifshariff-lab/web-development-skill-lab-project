# Weekly Review — AI Personal Growth System

A full-stack weekly reflection, goal tracking, habit consistency, and AI personal coaching application built around a 5–10 minute Sunday review cadence.

## Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4 (light & dark themes), Recharts, Lucide Icons, jsPDF.
- **Storage**: Browser `localStorage` (`src/lib/dataService.ts`) with full JSON backup export and reset controls — no login or external database required.
- **Backend**: Node.js + Express (`server.ts`) and Vercel serverless API routes (`api/`) serving AI Coach, Weekly Analysis, and optional Sunday reminder checks.
- **AI Engine**: Server-side `@google/genai` Interactions API (`gemini-helium`) with structured JSON output + Zod validation (`src/server/ai.ts`), plus optional OpenAI-compatible endpoint support via `AI_PROVIDER_URL`.
- **Automation**: Timezone-aware Sunday 7:00 PM background scheduler (`node-cron` in `src/server/scheduler.ts`) with idempotency, completed-review suppression, follow-up reminders, browser notifications, and optional SMTP email delivery.

## Core Modules

1. **Dashboard**: Real-time KPIs, current week's top goals, productivity chart, mid-week notes, AI insights summary, and milestone badges.
2. **Weekly Review**: Autosaving editor for Q1 (*What went well?*), Q2 (*What slipped?* + carry-forward prompt), Q3 (*Top 3 goals for next week*), voice dictation, mood/energy/rating sliders, and AI weekly analysis.
3. **Goals**: Full CRUD, milestones, progress tracking, filters, and carry-forward lineage.
4. **Habits**: Custom daily habits, 7-day matrix, current/longest streaks, and 28-day heatmap.
5. **Calendar**: Weekly and monthly historical views with review streak tracking.
6. **AI Coach**: Conversational coaching grounded in your saved local history.
7. **Analytics**: Interactive 7-day, monthly, quarterly, and yearly charts with documented formulas.
8. **Reports**: Weekly, monthly, quarterly, and annual summaries with PDF, CSV, and print exports.
9. **Settings**: Display name, optional reminder email, timezone, Sunday reminder schedule, notification channels, theme, AI tone, JSON backup export, and local data reset.

## Environment Variables

Configure via `.env` or deployment Secrets (never commit real secrets):

- `GEMINI_API_KEY`: Required for server-side Gemini Interactions API calls.
- `APP_URL`: Public URL of the deployed application.
- `AI_PROVIDER_URL`, `AI_PROVIDER_API_KEY`, `AI_MODEL`: Optional OpenAI-compatible override.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: Optional SMTP credentials for Sunday email reminders.

## Verification & Commands

```bash
npm install
npm run test            # Runs timezone/DST, scheduler, CSV, local storage, and AI validation tests
npm run lint            # TypeScript type-check (tsc --noEmit)
npm run build           # Production Vite bundle -> dist/
npm start               # Starts production Express server on port 3000
```

## Security Notes

- All data is stored locally in the user's browser via `localStorage` with no external database or account system.
- `GEMINI_API_KEY` and SMTP credentials stay strictly on the server, and backend `/api/*` routes enforce Zod validation and per-client rate limits (`src/server/rateLimit.ts`).
