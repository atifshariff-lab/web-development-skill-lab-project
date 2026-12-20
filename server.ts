import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createServer as createViteServer } from 'vite';
import { z } from 'zod';
import { requireAuth, type AuthRequest } from './src/server/auth.ts';
import {
  AiUpstreamError,
  AnalyzeReviewRequestSchema,
  CoachAskRequestSchema,
  askAiPersonalCoach,
  generateWeeklyAnalysis,
} from './src/server/ai.ts';
import { checkRateLimit } from './src/server/rateLimit.ts';
import {
  getRegisteredScheduleCount,
  isSmtpConfigured,
  registerUserSchedule,
  runScheduledCheckForUser,
  sendReminderEmail,
  startBackgroundScheduler,
} from './src/server/scheduler.ts';
import { getWeekBoundsForDate } from './src/shared/weekUtils.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ScheduleSyncSchema = z.object({
  displayName: z.string().min(1).max(120).optional().default('Member'),
  timezone: z.string().min(1).max(80),
  reminderDay: z.enum([
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
  ]),
  reminderTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  emailNotifications: z.boolean(),
  inAppNotifications: z.boolean(),
  browserNotifications: z.boolean(),
  followUpReminder: z.boolean(),
  completedWeeks: z.array(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).max(100),
});

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '1mb' }));
  app.use((err: unknown, _req: express.Request, res: express.Response, next: express.NextFunction) => {
    if (err instanceof SyntaxError && 'body' in err) {
      res.status(400).json({ error: 'Invalid JSON request body.' });
      return;
    }
    next(err);
  });

  // Start background Sunday reminder scheduler
  startBackgroundScheduler();

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      smtpConfigured: isSmtpConfigured(),
      geminiConfigured: Boolean(
        process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY',
      ),
      activeSchedules: getRegisteredScheduleCount(),
    });
  });

  app.post('/api/ai/analyze-review', requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user!.uid;
    const rl = checkRateLimit(`ai-analyze:${uid}`, 15, 15 * 60 * 1000);
    if (!rl.allowed) {
      res.status(429).json({
        error: `Rate limit exceeded. Please retry in ${rl.retryAfterSec} seconds.`,
      });
      return;
    }

    const parsed = AnalyzeReviewRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        error: 'Invalid review payload for AI analysis.',
        details: parsed.error.issues.map((i) => i.message),
      });
      return;
    }

    try {
      const result = await generateWeeklyAnalysis(parsed.data);
      res.json(result);
    } catch (err) {
      const status = err instanceof AiUpstreamError ? err.statusCode : 502;
      const message = err instanceof Error ? err.message : 'Failed to generate AI weekly analysis.';
      console.error(`AI weekly analysis error (${status}):`, message);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/ai/coach', requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user!.uid;
    const rl = checkRateLimit(`ai-coach:${uid}`, 30, 15 * 60 * 1000);
    if (!rl.allowed) {
      res.status(429).json({
        error: `Rate limit exceeded. Please retry in ${rl.retryAfterSec} seconds.`,
      });
      return;
    }

    const parsed = CoachAskRequestSchema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`);
      console.warn('AI coach validation error:', details.join('; '));
      res.status(400).json({
        error: 'Invalid coach request payload.',
        details,
      });
      return;
    }

    try {
      const result = await askAiPersonalCoach(parsed.data);
      res.json(result);
    } catch (err) {
      const status = err instanceof AiUpstreamError ? err.statusCode : 502;
      const message = err instanceof Error ? err.message : 'Failed to generate AI coach response.';
      console.error(`AI coach error (${status}):`, message);
      res.status(status).json({ error: message });
    }
  });

  app.post('/api/automation/check', requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user!.uid;
    const email = req.user!.email;
    const parsed = ScheduleSyncSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Invalid schedule configuration.' });
      return;
    }

    const record = registerUserSchedule({
      uid,
      email,
      ...parsed.data,
    });

    const deliveries = await runScheduledCheckForUser(record, new Date());
    const bounds = getWeekBoundsForDate(new Date(), record.timezone);

    res.json({
      weekStart: bounds.weekStart,
      weekEnd: bounds.weekEnd,
      deliveries,
      smtpConfigured: isSmtpConfigured(),
    });
  });

  app.post('/api/automation/test-email', requireAuth, async (req: AuthRequest, res) => {
    const uid = req.user!.uid;
    const rl = checkRateLimit(`email-test:${uid}`, 5, 15 * 60 * 1000);
    if (!rl.allowed) {
      res.status(429).json({
        error: `Please wait ${rl.retryAfterSec} seconds before testing email again.`,
      });
      return;
    }

    const timezone = typeof req.body?.timezone === 'string' ? req.body.timezone : 'UTC';
    const displayName =
      typeof req.body?.displayName === 'string' && req.body.displayName.trim()
        ? req.body.displayName.trim().slice(0, 120)
        : req.user!.name || 'Member';
    const bounds = getWeekBoundsForDate(new Date(), timezone);

    try {
      const result = await sendReminderEmail({
        to: req.user!.email,
        displayName,
        weekStart: bounds.weekStart,
        weekEnd: bounds.weekEnd,
      });

      if (!result.delivered) {
        res.status(503).json({
          delivered: false,
          error:
            'SMTP email credentials (SMTP_HOST, SMTP_USER, SMTP_PASS) are not configured on the server yet. In-app and browser notifications remain active.',
        });
        return;
      }

      res.json({ delivered: true, recipient: req.user!.email });
    } catch (err) {
      res.status(502).json({
        delivered: false,
        error: err instanceof Error ? err.message : 'SMTP delivery failed.',
      });
    }
  });

  app.get('/api/automation/status', requireAuth, (req: AuthRequest, res) => {
    const timezone = typeof req.query.timezone === 'string' ? req.query.timezone : 'UTC';
    const bounds = getWeekBoundsForDate(new Date(), timezone);
    res.json({
      smtpConfigured: isSmtpConfigured(),
      currentWeekStart: bounds.weekStart,
      currentWeekEnd: bounds.weekEnd,
      localTime: `${String(bounds.localParts.hour).padStart(2, '0')}:${String(bounds.localParts.minute).padStart(2, '0')}`,
      localDay: bounds.localParts.weekdayName,
    });
  });

  app.all('/api/*', (_req, res) => {
    res.status(404).json({ error: 'API route not found.' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Weekly Review server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
