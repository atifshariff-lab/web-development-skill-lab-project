/**
 * Timezone-aware Monday-to-Sunday week utilities and deterministic productivity math.
 * Avoids millisecond DST drift by converting local calendar dates cleanly.
 */

const WEEKDAY_INDEX: Record<string, number> = {
  Mon: 0,
  Tue: 1,
  Wed: 2,
  Thu: 3,
  Fri: 4,
  Sat: 5,
  Sun: 6,
};

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

export interface LocalDateTimeParts {
  year: number;
  month: number;
  day: number;
  hour: number;
  minute: number;
  weekdayName: (typeof DAY_NAMES)[number];
  weekdayShort: string;
  isoDate: string; // YYYY-MM-DD
}

export function getLocalDateTimeParts(date: Date, timeZone: string): LocalDateTimeParts {
  let validTz = 'UTC';
  try {
    Intl.DateTimeFormat(undefined, { timeZone });
    validTz = timeZone;
  } catch {
    validTz = 'UTC';
  }

  const formatter = new Intl.DateTimeFormat('en-US', {
    timeZone: validTz,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    weekday: 'short',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const lookup: Record<string, string> = {};
  for (const part of parts) {
    if (part.type !== 'literal') {
      lookup[part.type] = part.value;
    }
  }

  const year = Number(lookup.year);
  const month = Number(lookup.month);
  const day = Number(lookup.day);
  const rawHour = Number(lookup.hour);
  const hour = rawHour === 24 ? 0 : rawHour;
  const minute = Number(lookup.minute);
  const weekdayShort = lookup.weekday || 'Mon';
  const isoDate = `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

  const longDay = new Intl.DateTimeFormat('en-US', {
    timeZone: validTz,
    weekday: 'long',
  }).format(date) as (typeof DAY_NAMES)[number];

  return {
    year,
    month,
    day,
    hour,
    minute,
    weekdayName: DAY_NAMES.includes(longDay) ? longDay : 'Monday',
    weekdayShort,
    isoDate,
  };
}

/**
 * Pure calendar date arithmetic in UTC noon to prevent DST boundary skips.
 */
export function addDaysToIsoDate(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const utcNoon = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  utcNoon.setUTCDate(utcNoon.getUTCDate() + days);
  const yy = utcNoon.getUTCFullYear();
  const mm = String(utcNoon.getUTCMonth() + 1).padStart(2, '0');
  const dd = String(utcNoon.getUTCDate()).padStart(2, '0');
  return `${yy}-${mm}-${dd}`;
}

export function getMondayForIsoDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const utcNoon = new Date(Date.UTC(y, m - 1, d, 12, 0, 0));
  const jsDay = utcNoon.getUTCDay(); // 0=Sun, 1=Mon, ..., 6=Sat
  const offsetFromMonday = jsDay === 0 ? 6 : jsDay - 1;
  return addDaysToIsoDate(isoDate, -offsetFromMonday);
}

export function getWeekBoundsForDate(date: Date, timeZone: string): {
  weekStart: string;
  weekEnd: string;
  nextWeekStart: string;
  nextWeekEnd: string;
  prevWeekStart: string;
  localParts: LocalDateTimeParts;
} {
  const localParts = getLocalDateTimeParts(date, timeZone);
  const offsetFromMonday = WEEKDAY_INDEX[localParts.weekdayShort] ?? 0;
  const weekStart = addDaysToIsoDate(localParts.isoDate, -offsetFromMonday);
  const weekEnd = addDaysToIsoDate(weekStart, 6);
  const nextWeekStart = addDaysToIsoDate(weekStart, 7);
  const nextWeekEnd = addDaysToIsoDate(nextWeekStart, 6);
  const prevWeekStart = addDaysToIsoDate(weekStart, -7);

  return {
    weekStart,
    weekEnd,
    nextWeekStart,
    nextWeekEnd,
    prevWeekStart,
    localParts,
  };
}

export function getDaysInWeek(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDaysToIsoDate(weekStart, i));
}

export function formatWeekRange(weekStart: string, weekEnd?: string): string {
  const end = weekEnd ?? addDaysToIsoDate(weekStart, 6);
  const [sy, sm, sd] = weekStart.split('-').map(Number);
  const [ey, em, ed] = end.split('-').map(Number);
  const startD = new Date(Date.UTC(sy, sm - 1, sd, 12));
  const endD = new Date(Date.UTC(ey, em - 1, ed, 12));

  const fmtStart = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(startD);
  const fmtEnd = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(endD);

  return `${fmtStart} – ${fmtEnd}`;
}

export function formatShortDate(isoDate: string): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  }).format(dt);
}

/**
 * Deterministic Productivity Score (0-100) from real user metrics.
 * Formula:
 *   40% Weekly Self-Rating (weeklyRating / 10 * 40)
 *   35% Goal Execution ((completed + 0.5 * in_progress) / totalGoals * 35)
 *   25% Habit Consistency (completedLogs / expectedTargetLogs * 25, capped at 25)
 */
export function calculateProductivityScore(params: {
  weeklyRating: number;
  completedGoals: number;
  inProgressGoals: number;
  totalGoals: number;
  habitCompletions: number;
  habitTargetTotal: number;
}): number {
  const ratingScore = Math.max(0, Math.min(40, (params.weeklyRating / 10) * 40));

  let goalScore = 0;
  if (params.totalGoals > 0) {
    const weighted = params.completedGoals + 0.5 * params.inProgressGoals;
    goalScore = Math.min(35, (weighted / params.totalGoals) * 35);
  } else {
    // Neutral proportional credit if no goals were assigned yet
    goalScore = 17.5;
  }

  let habitScore = 0;
  if (params.habitTargetTotal > 0) {
    habitScore = Math.min(25, (params.habitCompletions / params.habitTargetTotal) * 25);
  } else {
    habitScore = 12.5;
  }

  return Math.round(ratingScore + goalScore + habitScore);
}

export function isDueForReminder(params: {
  now: Date;
  timeZone: string;
  reminderDay: string;
  reminderTime: string; // HH:MM
}): boolean {
  const local = getLocalDateTimeParts(params.now, params.timeZone);
  if (local.weekdayName !== params.reminderDay) {
    return false;
  }
  const [targetHour, targetMinute] = params.reminderTime.split(':').map(Number);
  const nowMinutes = local.hour * 60 + local.minute;
  const targetMinutes = targetHour * 60 + targetMinute;
  return nowMinutes >= targetMinutes;
}

export const COMMON_TIMEZONES = [
  'America/Los_Angeles',
  'America/Denver',
  'America/Chicago',
  'America/New_York',
  'America/Toronto',
  'America/Sao_Paulo',
  'Europe/London',
  'Europe/Paris',
  'Europe/Berlin',
  'Asia/Dubai',
  'Asia/Kolkata',
  'Asia/Singapore',
  'Asia/Tokyo',
  'Australia/Sydney',
  'UTC',
];
