import cron, { type ScheduledTask } from 'node-cron';
import nodemailer from 'nodemailer';
import {
  addDaysToIsoDate,
  getLocalDateTimeParts,
  getWeekBoundsForDate,
  isDueForReminder,
} from '../shared/weekUtils.ts';

export interface ScheduledUserRecord {
  uid: string;
  email: string;
  displayName: string;
  timezone: string;
  reminderDay: string;
  reminderTime: string;
  emailNotifications: boolean;
  inAppNotifications: boolean;
  browserNotifications: boolean;
  followUpReminder: boolean;
  completedWeeks: string[];
  sentEmailWeeks: string[];
  sentInAppWeeks: string[];
  sentFollowUpWeeks: string[];
  retryQueue: Array<{
    weekStart: string;
    attempts: number;
    nextRetryAt: number;
    lastError?: string;
  }>;
  updatedAt: number;
}

export interface DeliveryRecord {
  weekStart: string;
  type: 'sunday_prompt' | 'follow_up';
  channel: 'in_app' | 'email';
  title: string;
  message: string;
  deliveryStatus: 'sent' | 'failed' | 'suppressed';
  retryCount: number;
}

const userSchedules = new Map<string, ScheduledUserRecord>();
let cronTask: ScheduledTask | null = null;

export function isSmtpConfigured(): boolean {
  return Boolean(
    process.env.SMTP_HOST && process.env.SMTP_USER && process.env.SMTP_PASS,
  );
}

export function registerUserSchedule(input: {
  uid: string;
  email: string;
  displayName: string;
  timezone: string;
  reminderDay: string;
  reminderTime: string;
  emailNotifications: boolean;
  inAppNotifications: boolean;
  browserNotifications: boolean;
  followUpReminder: boolean;
  completedWeeks: string[];
}): ScheduledUserRecord {
  const existing = userSchedules.get(input.uid);
  const record: ScheduledUserRecord = {
    uid: input.uid,
    email: input.email,
    displayName: input.displayName,
    timezone: input.timezone || 'UTC',
    reminderDay: input.reminderDay || 'Sunday',
    reminderTime: input.reminderTime || '19:00',
    emailNotifications: input.emailNotifications,
    inAppNotifications: input.inAppNotifications,
    browserNotifications: input.browserNotifications,
    followUpReminder: input.followUpReminder,
    completedWeeks: Array.from(new Set(input.completedWeeks)),
    sentEmailWeeks: existing?.sentEmailWeeks ?? [],
    sentInAppWeeks: existing?.sentInAppWeeks ?? [],
    sentFollowUpWeeks: existing?.sentFollowUpWeeks ?? [],
    retryQueue: existing?.retryQueue ?? [],
    updatedAt: Date.now(),
  };
  userSchedules.set(input.uid, record);
  return record;
}

export async function sendReminderEmail(params: {
  to: string;
  displayName: string;
  weekStart: string;
  weekEnd: string;
  isFollowUp?: boolean;
}): Promise<{ delivered: boolean; reason?: string }> {
  if (!isSmtpConfigured()) {
    return {
      delivered: false,
      reason: 'SMTP_NOT_CONFIGURED',
    };
  }

  const transporter = nodemailer.createTransport({
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT || 587),
    secure: Number(process.env.SMTP_PORT || 587) === 465,
    auth: {
      user: process.env.SMTP_USER,
      pass: process.env.SMTP_PASS,
    },
  });

  const appUrl = process.env.APP_URL || 'http://localhost:3000';
  const subject = params.isFollowUp
    ? `Follow-up: Complete your Weekly Review (${params.weekStart} – ${params.weekEnd})`
    : `Sunday Weekly Review Reminder (${params.weekStart} – ${params.weekEnd})`;

  await transporter.sendMail({
    from: process.env.SMTP_FROM || 'Weekly Review <noreply@weeklyreview.app>',
    to: params.to,
    subject,
    text: `Hi ${params.displayName},\n\nTake 5–10 minutes to complete your weekly reflection for ${params.weekStart} to ${params.weekEnd}:\n1. What went well this week?\n2. What slipped this week?\n3. What are your top three goals for next week?\n\nOpen your review: ${appUrl}\n`,
  });

  return { delivered: true };
}

/**
 * Pure, testable evaluation of whether a user is due for a Sunday prompt or follow-up.
 */
export function evaluateReminderForUser(
  record: ScheduledUserRecord,
  now: Date,
): {
  currentWeekStart: string;
  currentWeekEnd: string;
  shouldCreateInAppPrompt: boolean;
  shouldSendEmailPrompt: boolean;
  shouldCreateFollowUp: boolean;
  suppressedBecauseCompleted: boolean;
} {
  const { weekStart, weekEnd, prevWeekStart } = getWeekBoundsForDate(now, record.timezone);
  const local = getLocalDateTimeParts(now, record.timezone);
  const isCurrentCompleted = record.completedWeeks.includes(weekStart);

  const dueNow = isDueForReminder({
    now,
    timeZone: record.timezone,
    reminderDay: record.reminderDay,
    reminderTime: record.reminderTime,
  });

  const shouldCreateInAppPrompt =
    record.inAppNotifications &&
    dueNow &&
    !isCurrentCompleted &&
    !record.sentInAppWeeks.includes(weekStart);

  const shouldSendEmailPrompt =
    record.emailNotifications &&
    dueNow &&
    !isCurrentCompleted &&
    !record.sentEmailWeeks.includes(weekStart);

  // Follow-up check: if yesterday was their reminderDay (e.g. Monday after Sunday) and previous week is still incomplete
  const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const reminderIdx = dayNames.indexOf(record.reminderDay);
  const followUpDay = dayNames[(reminderIdx + 1) % 7];
  const targetWeekForFollowUp = record.reminderDay === 'Sunday' ? prevWeekStart : weekStart;
  const isFollowUpTargetCompleted = record.completedWeeks.includes(targetWeekForFollowUp);

  const shouldCreateFollowUp =
    record.followUpReminder &&
    local.weekdayName === followUpDay &&
    local.hour >= 9 &&
    !isFollowUpTargetCompleted &&
    !record.sentFollowUpWeeks.includes(targetWeekForFollowUp);

  return {
    currentWeekStart: weekStart,
    currentWeekEnd: weekEnd,
    shouldCreateInAppPrompt,
    shouldSendEmailPrompt,
    shouldCreateFollowUp,
    suppressedBecauseCompleted: dueNow && isCurrentCompleted,
  };
}

export async function runScheduledCheckForUser(
  record: ScheduledUserRecord,
  now = new Date(),
): Promise<DeliveryRecord[]> {
  const evaluation = evaluateReminderForUser(record, now);
  const deliveries: DeliveryRecord[] = [];
  const { weekStart, weekEnd, prevWeekStart } = getWeekBoundsForDate(now, record.timezone);

  if (evaluation.shouldCreateInAppPrompt) {
    record.sentInAppWeeks.push(weekStart);
    deliveries.push({
      weekStart,
      type: 'sunday_prompt',
      channel: 'in_app',
      title: `Weekly Review Ready (${weekStart})`,
      message: `It's ${record.reminderDay} at ${record.reminderTime} (${record.timezone}). Reflect on ${weekStart} – ${weekEnd} and set your top 3 goals for next week.`,
      deliveryStatus: 'sent',
      retryCount: 0,
    });
  }

  if (evaluation.shouldSendEmailPrompt) {
    try {
      const emailRes = await sendReminderEmail({
        to: record.email,
        displayName: record.displayName,
        weekStart,
        weekEnd,
      });
      if (emailRes.delivered) {
        record.sentEmailWeeks.push(weekStart);
        deliveries.push({
          weekStart,
          type: 'sunday_prompt',
          channel: 'email',
          title: `Email Reminder Sent (${weekStart})`,
          message: `Weekly review reminder sent to ${record.email}.`,
          deliveryStatus: 'sent',
          retryCount: 0,
        });
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Email delivery error';
      record.retryQueue.push({
        weekStart,
        attempts: 1,
        nextRetryAt: Date.now() + 5 * 60 * 1000,
        lastError: errMsg,
      });
      deliveries.push({
        weekStart,
        type: 'sunday_prompt',
        channel: 'email',
        title: `Email Reminder Failed (${weekStart})`,
        message: `Scheduled retry queued after transient failure.`,
        deliveryStatus: 'failed',
        retryCount: 1,
      });
    }
  }

  if (evaluation.shouldCreateFollowUp) {
    const targetWeek = record.reminderDay === 'Sunday' ? prevWeekStart : weekStart;
    const targetEnd = addDaysToIsoDate(targetWeek, 6);
    record.sentFollowUpWeeks.push(targetWeek);
    deliveries.push({
      weekStart: targetWeek,
      type: 'follow_up',
      channel: 'in_app',
      title: `Follow-up: Review for ${targetWeek}`,
      message: `Your review for ${targetWeek} – ${targetEnd} is still open. Take 5 minutes to wrap up or skip the week.`,
      deliveryStatus: 'sent',
      retryCount: 0,
    });
  }

  // Process retry queue (bounded max 3 attempts)
  const remainingRetries: ScheduledUserRecord['retryQueue'] = [];
  for (const job of record.retryQueue) {
    if (record.completedWeeks.includes(job.weekStart) || record.sentEmailWeeks.includes(job.weekStart)) {
      continue;
    }
    if (Date.now() < job.nextRetryAt) {
      remainingRetries.push(job);
      continue;
    }
    if (job.attempts >= 3) {
      continue;
    }
    try {
      const emailRes = await sendReminderEmail({
        to: record.email,
        displayName: record.displayName,
        weekStart: job.weekStart,
        weekEnd: addDaysToIsoDate(job.weekStart, 6),
      });
      if (emailRes.delivered) {
        record.sentEmailWeeks.push(job.weekStart);
      }
    } catch (err) {
      remainingRetries.push({
        weekStart: job.weekStart,
        attempts: job.attempts + 1,
        nextRetryAt: Date.now() + Math.pow(2, job.attempts) * 5 * 60 * 1000,
        lastError: err instanceof Error ? err.message : 'Retry failed',
      });
    }
  }
  record.retryQueue = remainingRetries;
  record.updatedAt = Date.now();

  return deliveries;
}

export function startBackgroundScheduler(): void {
  if (cronTask) return;
  // Runs every 15 minutes to evaluate timezone-aware Sunday reminders & retries
  cronTask = cron.schedule('*/15 * * * *', async () => {
    const now = new Date();
    for (const record of userSchedules.values()) {
      try {
        await runScheduledCheckForUser(record, now);
      } catch (err) {
        console.error(`Scheduler error for user ${record.uid}:`, err);
      }
    }
  });
}

export function getRegisteredScheduleCount(): number {
  return userSchedules.size;
}
