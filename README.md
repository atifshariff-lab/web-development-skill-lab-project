# Weekly Review — AI Personal Growth System

A full-stack weekly reflection, goal tracking, habit consistency, and AI personal coaching application built around a 5–10 minute Sunday review cadence.

## Architecture

- **Frontend**: React 19, TypeScript, Tailwind CSS v4 (light & dark themes), Recharts, Lucide Icons, jsPDF.
- **Backend**: Node.js + Express (`server.ts`) serving Vite in development and `dist/` in production.
- **Database & Auth**: Firebase Authentication (Google Sign-In + Email/Password with email verification & password reset) and Cloud Firestore with hardened per-user security rules (`firestore.rules`).
- **AI Engine**: Server-side `@google/genai` Interactions API (`gemini-4-hydrogen`) with structured JSON output + Zod validation (`src/server/ai.ts`), plus optional OpenAI-compatible endpoint support via `AI_PROVIDER_URL`.
- **Automation**: Timezone-aware Sunday 7:00 PM background scheduler (`node-cron` in `src/server/scheduler.ts`) with idempotency, completed-review suppression, follow-up reminders, browser notifications, and optional SMTP email delivery.

## Core Modules

1. **Landing Page & Auth**: Value proposition, interactive 3-question preview, analytics/AI overview, plans, FAQ, and Firebase Auth.
2. **Dashboard**: Real-time KPIs, current week's top goals, productivity chart, mid-week notes, AI insights summary, and milestone badges.
3. **Weekly Review**: Autosaving editor for Q1 (*What went well?*), Q2 (*What slipped?* + carry-forward prompt), Q3 (*Top 3 goals for next week*), voice dictation, mood/energy/rating sliders, and AI weekly analysis.
4. **Goals**: Full CRUD, milestones, progress tracking, filters, and carry-forward lineage.
5. **Habits**: Custom daily habits, 7-day matrix, current/longest streaks, and 28-day heatmap.
6. **Calendar**: Weekly and monthly historical views with review streak tracking.
7. **AI Coach**: Conversational coaching grounded strictly in the authenticated user's saved history.
8. **Analytics**: Interactive 7-day, monthly, quarterly, and yearly charts with documented formulas.
9. **Reports**: Weekly, monthly, quarterly, and annual summaries with PDF, CSV, and print exports.
10. **Settings**: Timezone, Sunday reminder schedule, notification channels, theme, AI tone, JSON backup export, and account deletion.

## Environment Variables

Configure via `.env` or deployment Secrets (never commit real secrets):

- `GEMINI_API_KEY`: Required for server-side Gemini Interactions API calls.
- `APP_URL`: Public URL of the deployed application.
- `AI_PROVIDER_URL`, `AI_PROVIDER_API_KEY`, `AI_MODEL`: Optional OpenAI-compatible override.
- `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS`, `SMTP_FROM`: Optional SMTP credentials for Sunday email reminders.

## Verification & Commands

```bash
npm install
npm run test            # Runs timezone/DST, scheduler, and AI validation tests
npx tsx firestore.rules.test.ts
npx eslint firestore.rules
npm run lint            # TypeScript type-check (tsc --noEmit)
npm run build           # Production Vite bundle -> dist/
npm start               # Starts production Express server on port 3000
```

## Security Notes

- All Firestore collections are scoped under `/users/{userId}/...` and protected by `firestore.rules` requiring verified user identity (`request.auth.token.email_verified == true`), strict schema validation, bounded payload sizes, and immutable ownership fields.
- All backend `/api/*` routes verify the caller's Firebase ID token signature on the server (`src/server/auth.ts`) and enforce per-user rate limits (`src/server/rateLimit.ts`).
- `GEMINI_API_KEY` and SMTP credentials never leave the server.
