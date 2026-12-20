import type {
  AchievementBadge,
  AiWeeklyInsight,
  CoachMessage,
  Goal,
  Habit,
  HabitLog,
  JournalEntry,
  NotificationItem,
  UserProfile,
  WeeklyReview,
} from '../shared/types';
import { addDaysToIsoDate, getWeekBoundsForDate } from '../shared/weekUtils';

export const LOCAL_USER_ID = 'local-user';
const STORAGE_KEY = 'weekly_review_local_data_v1';

interface LocalWorkspaceStore {
  profile: UserProfile | null;
  weeklyReviews: Record<string, WeeklyReview>;
  goals: Record<string, Goal>;
  habits: Record<string, Habit>;
  habitLogs: Record<string, HabitLog>;
  aiInsights: Record<string, AiWeeklyInsight>;
  coachMessages: Record<string, CoachMessage>;
  notifications: Record<string, NotificationItem>;
  journalEntries: Record<string, JournalEntry>;
  achievements: Record<string, AchievementBadge>;
}

const memoryFallback = new Map<string, string>();

function createEmptyStore(): LocalWorkspaceStore {
  return {
    profile: null,
    weeklyReviews: {},
    goals: {},
    habits: {},
    habitLogs: {},
    aiInsights: {},
    coachMessages: {},
    notifications: {},
    journalEntries: {},
    achievements: {},
  };
}

function readRawStorage(key: string): string | null {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return memoryFallback.get(key) ?? null;
    }
  }
  return memoryFallback.get(key) ?? null;
}

function writeRawStorage(key: string, value: string): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.setItem(key, value);
      return;
    } catch {
      // Fall through to in-memory storage if localStorage is unavailable or full
    }
  }
  memoryFallback.set(key, value);
}

function removeRawStorage(key: string): void {
  if (typeof window !== 'undefined' && window.localStorage) {
    try {
      window.localStorage.removeItem(key);
    } catch {
      // Ignore storage removal errors
    }
  }
  memoryFallback.delete(key);
}

function readStore(): LocalWorkspaceStore {
  const raw = readRawStorage(STORAGE_KEY);
  if (!raw) return createEmptyStore();
  try {
    const parsed = JSON.parse(raw) as Partial<LocalWorkspaceStore>;
    return {
      profile: parsed.profile ?? null,
      weeklyReviews: parsed.weeklyReviews ?? {},
      goals: parsed.goals ?? {},
      habits: parsed.habits ?? {},
      habitLogs: parsed.habitLogs ?? {},
      aiInsights: parsed.aiInsights ?? {},
      coachMessages: parsed.coachMessages ?? {},
      notifications: parsed.notifications ?? {},
      journalEntries: parsed.journalEntries ?? {},
      achievements: parsed.achievements ?? {},
    };
  } catch {
    return createEmptyStore();
  }
}

function writeStore(store: LocalWorkspaceStore): void {
  writeRawStorage(STORAGE_KEY, JSON.stringify(store));
}

function nowIso(): string {
  return new Date().toISOString();
}

function sanitizeId(raw: string, fallback = 'item'): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_\-]/g, '_').slice(0, 128);
  return cleaned || fallback;
}

function clampStringList(list: string[], maxItems: number, maxLen: number): string[] {
  return list
    .map((s) => s.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function isIsoDate(raw: string): boolean {
  return typeof raw === 'string' && /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(raw);
}

function isValidTimeHHMM(raw: string): boolean {
  return typeof raw === 'string' && /^([01][0-9]|2[0-3]):[0-5][0-9]$/.test(raw);
}

function getComparableValue(raw: unknown): number | string {
  if (typeof raw === 'string') return raw;
  if (typeof raw === 'number') return raw;
  if (raw && typeof raw === 'object') {
    if (typeof (raw as { seconds?: unknown }).seconds === 'number') {
      return (raw as { seconds: number }).seconds * 1000;
    }
  }
  return 0;
}

function sortItems<T>(items: T[], field: keyof T & string, direction: 'asc' | 'desc', maxItems: number): T[] {
  const copy = [...items];
  copy.sort((a, b) => {
    const av = getComparableValue((a as Record<string, unknown>)[field]);
    const bv = getComparableValue((b as Record<string, unknown>)[field]);
    if (av === bv) return 0;
    const cmp = av < bv ? -1 : 1;
    return direction === 'asc' ? cmp : -cmp;
  });
  return copy.slice(0, maxItems);
}

// ---------------------------------------------------------------------------
// User Profile
// ---------------------------------------------------------------------------

export async function getUserProfile(_uid: string): Promise<UserProfile | null> {
  const store = readStore();
  return store.profile;
}

export async function createOrEnsureUserProfile(params: {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  skipExistenceCheck?: boolean;
}): Promise<UserProfile> {
  const store = readStore();
  if (!params.skipExistenceCheck && store.profile) {
    return store.profile;
  }

  const detectedTz =
    typeof Intl !== 'undefined'
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
      : 'UTC';

  const cleanEmail = (params.email || '').trim().slice(0, 254);
  const cleanDisplayName = (
    (params.displayName || '').trim() ||
    cleanEmail.split('@')[0] ||
    'Member'
  ).slice(0, 120);

  const timestamp = nowIso();
  const profileData: UserProfile = {
    uid: params.uid || LOCAL_USER_ID,
    email: cleanEmail,
    displayName: cleanDisplayName,
    photoURL: (params.photoURL || '').trim().slice(0, 500),
    timezone: (detectedTz.trim() || 'UTC').slice(0, 80),
    reminderDay: 'Sunday',
    reminderTime: '19:00',
    inAppNotifications: true,
    emailNotifications: false,
    browserNotifications: false,
    followUpReminder: true,
    theme: 'light',
    aiEnabled: true,
    aiTone: 'analytical',
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  store.profile = profileData;
  writeStore(store);
  return profileData;
}

export async function updateUserProfile(
  uid: string,
  updates: Partial<Omit<UserProfile, 'uid' | 'createdAt' | 'updatedAt'>>,
): Promise<void> {
  if (updates.reminderTime !== undefined && !isValidTimeHHMM(updates.reminderTime)) {
    throw new Error('Reminder time must be in HH:MM 24-hour format.');
  }
  const store = readStore();
  const current =
    store.profile ??
    (await createOrEnsureUserProfile({
      uid: uid || LOCAL_USER_ID,
      email: '',
      displayName: 'Member',
      skipExistenceCheck: true,
    }));

  const updated: UserProfile = {
    ...current,
    updatedAt: nowIso(),
  };

  if (updates.email !== undefined) updated.email = updates.email.trim().slice(0, 254);
  if (updates.displayName !== undefined) updated.displayName = updates.displayName.trim().slice(0, 120) || 'Member';
  if (updates.photoURL !== undefined) updated.photoURL = updates.photoURL.trim().slice(0, 500);
  if (updates.timezone !== undefined) updated.timezone = (updates.timezone.trim() || 'UTC').slice(0, 80);
  if (updates.reminderDay !== undefined) updated.reminderDay = updates.reminderDay;
  if (updates.reminderTime !== undefined) updated.reminderTime = updates.reminderTime;
  if (updates.inAppNotifications !== undefined) updated.inAppNotifications = updates.inAppNotifications;
  if (updates.emailNotifications !== undefined) updated.emailNotifications = updates.emailNotifications;
  if (updates.browserNotifications !== undefined) updated.browserNotifications = updates.browserNotifications;
  if (updates.followUpReminder !== undefined) updated.followUpReminder = updates.followUpReminder;
  if (updates.theme !== undefined) updated.theme = updates.theme;
  if (updates.aiEnabled !== undefined) updated.aiEnabled = updates.aiEnabled;
  if (updates.aiTone !== undefined) updated.aiTone = updates.aiTone;

  store.profile = updated;
  writeStore(store);
}

// ---------------------------------------------------------------------------
// Weekly Reviews
// ---------------------------------------------------------------------------

export async function listWeeklyReviews(_uid: string): Promise<WeeklyReview[]> {
  const store = readStore();
  return sortItems(Object.values(store.weeklyReviews), 'weekStart', 'desc', 104);
}

export async function getWeeklyReview(_uid: string, weekStart: string): Promise<WeeklyReview | null> {
  const store = readStore();
  return store.weeklyReviews[weekStart] ?? null;
}

export async function saveWeeklyReview(
  uid: string,
  review: Omit<WeeklyReview, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const weekId = review.weekStart;
  if (!isIsoDate(weekId)) {
    throw new Error('Review week start date must be in YYYY-MM-DD format.');
  }

  const store = readStore();
  const existing = store.weeklyReviews[weekId];
  const timestamp = nowIso();

  store.weeklyReviews[weekId] = {
    id: weekId,
    userId: uid || LOCAL_USER_ID,
    weekStart: weekId,
    weekEnd: isIsoDate(review.weekEnd) ? review.weekEnd : addDaysToIsoDate(weekId, 6),
    status: review.status,
    wentWell: (review.wentWell || '').slice(0, 8000),
    achievements: clampStringList(review.achievements || [], 20, 300),
    achievementTags: clampStringList(review.achievementTags || [], 12, 60),
    slipped: (review.slipped || '').slice(0, 8000),
    unfinishedTasks: clampStringList(review.unfinishedTasks || [], 20, 300),
    obstacles: clampStringList(review.obstacles || [], 15, 200),
    distractions: clampStringList(review.distractions || [], 15, 200),
    improvementNotes: (review.improvementNotes || '').slice(0, 4000),
    weeklyRating: Math.max(1, Math.min(10, Math.round(review.weeklyRating || 7))),
    mood: review.mood || 'focused',
    energyLevel: Math.max(1, Math.min(10, Math.round(review.energyLevel || 7))),
    biggestAchievement: (review.biggestAchievement || '').slice(0, 1000),
    biggestLesson: (review.biggestLesson || '').slice(0, 1000),
    oneThingToImprove: (review.oneThingToImprove || '').slice(0, 1000),
    productivityScore: Math.max(0, Math.min(100, Math.round(review.productivityScore || 0))),
    completedAt:
      review.status === 'completed'
        ? existing?.completedAt ?? timestamp
        : null,
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };

  writeStore(store);
}

// ---------------------------------------------------------------------------
// Goals
// ---------------------------------------------------------------------------

export async function listGoals(_uid: string): Promise<Goal[]> {
  const store = readStore();
  return sortItems(Object.values(store.goals), 'weekStart', 'desc', 200);
}

export async function saveGoal(
  uid: string,
  goal: Omit<Goal, 'userId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const cleanTitle = (goal.title || '').trim().slice(0, 200);
  if (!cleanTitle) {
    throw new Error('Goal title cannot be empty.');
  }
  if (!isIsoDate(goal.weekStart)) {
    throw new Error('Goal week start date must be in YYYY-MM-DD format.');
  }
  const goalId = sanitizeId(goal.id || `goal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const store = readStore();
  const existing = store.goals[goalId];
  const timestamp = nowIso();

  const cleanMilestones = (goal.milestones || []).slice(0, 15).map((m) => ({
    id: sanitizeId(m.id || `m_${Math.random().toString(36).slice(2, 7)}`),
    title: (m.title || '').slice(0, 200),
    completed: Boolean(m.completed),
  }));

  store.goals[goalId] = {
    id: goalId,
    userId: uid || LOCAL_USER_ID,
    weekStart: goal.weekStart,
    slotIndex: typeof goal.slotIndex === 'number' ? Math.max(0, Math.min(20, goal.slotIndex)) : 0,
    title: cleanTitle,
    description: (goal.description || '').slice(0, 2000),
    priority: goal.priority || 'medium',
    category: (goal.category || 'General').trim().slice(0, 60) || 'General',
    deadline: (goal.deadline || '').slice(0, 20),
    measurableTarget: (goal.measurableTarget || '').slice(0, 300),
    longTermObjective: (goal.longTermObjective || '').slice(0, 200),
    status: goal.status || 'pending',
    progress: Math.max(0, Math.min(100, Math.round(goal.progress || 0))),
    milestones: cleanMilestones,
    ...(existing?.carriedFromGoalId
      ? { carriedFromGoalId: existing.carriedFromGoalId }
      : goal.carriedFromGoalId?.trim()
        ? { carriedFromGoalId: sanitizeId(goal.carriedFromGoalId.trim()) }
        : {}),
    ...(goal.carriedToWeekStart && isIsoDate(goal.carriedToWeekStart.trim())
      ? { carriedToWeekStart: goal.carriedToWeekStart.trim() }
      : existing?.carriedToWeekStart
        ? { carriedToWeekStart: existing.carriedToWeekStart }
        : {}),
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };

  writeStore(store);
  return goalId;
}

export async function deleteGoal(_uid: string, goalId: string): Promise<void> {
  const store = readStore();
  delete store.goals[goalId];
  writeStore(store);
}

export async function carryForwardGoal(
  uid: string,
  sourceGoal: Goal,
  targetWeekStart: string,
  editedFields?: { title?: string; description?: string; priority?: Goal['priority']; measurableTarget?: string },
): Promise<string> {
  if (!isIsoDate(targetWeekStart)) {
    throw new Error('Target week start date must be in YYYY-MM-DD format.');
  }
  const cleanTitle = (editedFields?.title ?? sourceGoal.title).trim().slice(0, 200);
  if (!cleanTitle) {
    throw new Error('Carried goal title cannot be empty.');
  }

  const store = readStore();
  const timestamp = nowIso();
  const newGoalId = sanitizeId(`goal_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);

  const cleanMilestones = (sourceGoal.milestones || []).slice(0, 15).map((m) => ({
    id: sanitizeId(m.id || `m_${Math.random().toString(36).slice(2, 7)}`),
    title: (m.title || '').slice(0, 200),
    completed: Boolean(m.completed),
  }));

  if (store.goals[sourceGoal.id]) {
    store.goals[sourceGoal.id] = {
      ...store.goals[sourceGoal.id],
      status: 'carried_forward',
      carriedToWeekStart: targetWeekStart,
      updatedAt: timestamp,
    };
  }

  store.goals[newGoalId] = {
    id: newGoalId,
    userId: uid || LOCAL_USER_ID,
    weekStart: targetWeekStart,
    slotIndex: typeof sourceGoal.slotIndex === 'number' ? Math.max(0, Math.min(20, sourceGoal.slotIndex)) : 0,
    title: cleanTitle,
    description: (editedFields?.description ?? sourceGoal.description ?? '').slice(0, 2000),
    priority: editedFields?.priority ?? sourceGoal.priority,
    category: (sourceGoal.category || 'General').trim().slice(0, 60) || 'General',
    deadline: addDaysToIsoDate(targetWeekStart, 6),
    measurableTarget: (editedFields?.measurableTarget ?? sourceGoal.measurableTarget ?? '').slice(0, 300),
    longTermObjective: (sourceGoal.longTermObjective ?? '').slice(0, 200),
    status: 'pending',
    progress: sourceGoal.progress < 100 ? Math.max(0, Math.min(100, Math.round(sourceGoal.progress))) : 0,
    milestones: cleanMilestones,
    carriedFromGoalId: sanitizeId(sourceGoal.id),
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  writeStore(store);
  return newGoalId;
}

// ---------------------------------------------------------------------------
// Habits & Habit Logs
// ---------------------------------------------------------------------------

export async function listHabits(_uid: string): Promise<Habit[]> {
  const store = readStore();
  return Object.values(store.habits).slice(0, 50);
}

export async function saveHabit(
  uid: string,
  habit: Omit<Habit, 'userId' | 'createdAt' | 'updatedAt'>,
): Promise<string> {
  const cleanName = (habit.name || '').trim().slice(0, 120);
  if (!cleanName) {
    throw new Error('Habit name cannot be empty.');
  }
  const habitId = sanitizeId(habit.id || `habit_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const store = readStore();
  const existing = store.habits[habitId];
  const timestamp = nowIso();

  store.habits[habitId] = {
    id: habitId,
    userId: uid || LOCAL_USER_ID,
    name: cleanName,
    description: (habit.description || '').slice(0, 500),
    category: (habit.category || 'Daily').trim().slice(0, 60) || 'Daily',
    targetDaysPerWeek: Math.max(1, Math.min(7, Math.round(habit.targetDaysPerWeek || 5))),
    archived: Boolean(habit.archived),
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };

  writeStore(store);
  return habitId;
}

export async function deleteHabit(_uid: string, habitId: string): Promise<void> {
  const store = readStore();
  delete store.habits[habitId];
  writeStore(store);
}

export async function listHabitLogs(_uid: string): Promise<HabitLog[]> {
  const store = readStore();
  return sortItems(Object.values(store.habitLogs), 'date', 'desc', 400);
}

export async function toggleHabitLog(
  uid: string,
  habitId: string,
  date: string,
  completed: boolean,
): Promise<void> {
  if (!isIsoDate(date)) {
    throw new Error('Habit log date must be in YYYY-MM-DD format.');
  }
  const cleanHabitId = sanitizeId(habitId);
  const logId = sanitizeId(`${cleanHabitId}_${date}`);
  const store = readStore();
  const existing = store.habitLogs[logId];
  const timestamp = nowIso();

  store.habitLogs[logId] = {
    id: logId,
    userId: uid || LOCAL_USER_ID,
    habitId: cleanHabitId,
    date,
    completed: Boolean(completed),
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };

  writeStore(store);
}

// ---------------------------------------------------------------------------
// AI Insights & Coach Messages
// ---------------------------------------------------------------------------

export async function listAiInsights(_uid: string): Promise<AiWeeklyInsight[]> {
  const store = readStore();
  return sortItems(Object.values(store.aiInsights), 'weekStart', 'desc', 52);
}

export async function saveAiInsight(
  uid: string,
  insight: Omit<AiWeeklyInsight, 'id' | 'userId' | 'createdAt' | 'updatedAt'>,
): Promise<void> {
  const weekId = insight.weekStart;
  if (!isIsoDate(weekId)) {
    throw new Error('Insight week start date must be in YYYY-MM-DD format.');
  }
  const store = readStore();
  const existing = store.aiInsights[weekId];
  const timestamp = nowIso();

  store.aiInsights[weekId] = {
    id: weekId,
    userId: uid || LOCAL_USER_ID,
    weekStart: weekId,
    weeklySummary: (insight.weeklySummary || '').trim().slice(0, 3000) || 'Summary unavailable for this week.',
    achievements: clampStringList(insight.achievements || [], 15, 400),
    improvementAreas: clampStringList(insight.improvementAreas || [], 15, 400),
    recurringObstacles: clampStringList(insight.recurringObstacles || [], 15, 400),
    productivityObservations:
      (insight.productivityObservations || '').trim().slice(0, 2000) || 'No productivity observations recorded.',
    goalAnalysis:
      (insight.goalAnalysis || '').trim().slice(0, 2000) || 'No goal analysis recorded.',
    habitObservations: (insight.habitObservations || '').trim().slice(0, 2000),
    unfinishedGoalReasons: (insight.unfinishedGoalReasons || '').trim().slice(0, 2000),
    recommendations: clampStringList(insight.recommendations || [], 10, 500),
    nextWeekStrategy:
      (insight.nextWeekStrategy || '').trim().slice(0, 2000) || 'Focus on your top three priorities next week.',
    motivationalMessage:
      (insight.motivationalMessage || '').trim().slice(0, 1000) || 'Keep building momentum one week at a time.',
    modelUsed: (insight.modelUsed || '').trim().slice(0, 80) || 'gemini-helium',
    createdAt: existing?.createdAt ?? timestamp,
    updatedAt: timestamp,
  };

  writeStore(store);
}

export async function listCoachMessages(_uid: string): Promise<CoachMessage[]> {
  const store = readStore();
  return sortItems(Object.values(store.coachMessages), 'createdAt', 'asc', 100);
}

export async function saveCoachMessage(
  uid: string,
  role: 'user' | 'assistant',
  content: string,
): Promise<string> {
  const cleanContent = content.trim().slice(0, 12000);
  if (!cleanContent) {
    throw new Error('Coach message cannot be empty.');
  }
  const messageId = sanitizeId(`msg_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`);
  const store = readStore();
  const timestamp = nowIso();

  store.coachMessages[messageId] = {
    id: messageId,
    userId: uid || LOCAL_USER_ID,
    role,
    content: cleanContent,
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  writeStore(store);
  return messageId;
}

// ---------------------------------------------------------------------------
// Notifications & Journal & Achievements
// ---------------------------------------------------------------------------

export async function listNotifications(_uid: string): Promise<NotificationItem[]> {
  const store = readStore();
  return sortItems(Object.values(store.notifications), 'createdAt', 'desc', 50);
}

export async function createNotificationIfMissing(
  uid: string,
  item: Omit<NotificationItem, 'userId' | 'createdAt' | 'updatedAt'>,
): Promise<boolean> {
  if (!isIsoDate(item.weekStart)) {
    throw new Error('Notification week start date must be in YYYY-MM-DD format.');
  }
  const notifId = sanitizeId(
    item.id || `notif_${item.weekStart}_${item.type}`,
    `notif_${Date.now()}`,
  );
  const store = readStore();
  if (store.notifications[notifId]) return false;

  const timestamp = nowIso();
  store.notifications[notifId] = {
    id: notifId,
    userId: uid || LOCAL_USER_ID,
    weekStart: item.weekStart,
    type: item.type,
    title: (item.title.trim() || 'Weekly Review Reminder').slice(0, 200),
    message: (item.message.trim() || 'Time for your weekly review.').slice(0, 1000),
    channel: item.channel,
    deliveryStatus: item.deliveryStatus,
    read: item.read,
    retryCount: Math.max(0, Math.min(10, Math.round(item.retryCount || 0))),
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  writeStore(store);
  return true;
}

export async function markNotificationRead(_uid: string, notifId: string): Promise<void> {
  const store = readStore();
  if (store.notifications[notifId]) {
    store.notifications[notifId] = {
      ...store.notifications[notifId],
      read: true,
      updatedAt: nowIso(),
    };
    writeStore(store);
  }
}

export async function listJournalEntries(_uid: string): Promise<JournalEntry[]> {
  const store = readStore();
  return sortItems(Object.values(store.journalEntries), 'createdAt', 'desc', 60);
}

export async function addJournalEntry(
  uid: string,
  weekStart: string,
  content: string,
  tag = 'Reflection',
): Promise<void> {
  const cleanContent = content.trim().slice(0, 4000);
  if (!cleanContent) {
    throw new Error('Journal entry cannot be empty.');
  }
  if (!isIsoDate(weekStart)) {
    throw new Error('Journal week start date must be in YYYY-MM-DD format.');
  }
  const entryId = sanitizeId(`jrnl_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const store = readStore();
  const timestamp = nowIso();

  store.journalEntries[entryId] = {
    id: entryId,
    userId: uid || LOCAL_USER_ID,
    weekStart,
    content: cleanContent,
    tag: tag.slice(0, 60),
    createdAt: timestamp,
    updatedAt: timestamp,
  };

  writeStore(store);
}

export async function listAchievements(_uid: string): Promise<AchievementBadge[]> {
  const store = readStore();
  return Object.values(store.achievements).slice(0, 30);
}

export async function evaluateAndAwardBadges(params: {
  uid: string;
  reviews: WeeklyReview[];
  goals: Goal[];
  habitLogs: HabitLog[];
  existingBadges: AchievementBadge[];
}): Promise<AchievementBadge[]> {
  const { uid, reviews, goals, habitLogs, existingBadges } = params;
  const existingKeys = new Set(existingBadges.map((b) => b.badgeKey));

  const completedReviews = reviews.filter((r) => r.status === 'completed');
  const completedGoals = goals.filter((g) => g.status === 'completed');
  const completedHabitDays = habitLogs.filter((l) => l.completed);

  const candidates: Array<{ badgeKey: string; title: string; description: string }> = [];
  if (completedReviews.length >= 1) {
    candidates.push({
      badgeKey: 'first_review',
      title: 'First Sunday Reflection',
      description: 'Completed your first structured weekly review.',
    });
  }
  if (completedReviews.length >= 4) {
    candidates.push({
      badgeKey: 'four_reviews',
      title: 'Monthly Rhythm',
      description: 'Completed 4 weekly reviews.',
    });
  }
  if (completedGoals.length >= 3) {
    candidates.push({
      badgeKey: 'three_goals',
      title: 'Top 3 Finisher',
      description: 'Completed 3 weekly goals.',
    });
  }
  if (completedGoals.length >= 10) {
    candidates.push({
      badgeKey: 'ten_goals',
      title: 'Execution Momentum',
      description: 'Completed 10 weekly goals across your review cycles.',
    });
  }
  if (completedHabitDays.length >= 14) {
    candidates.push({
      badgeKey: 'habit_14',
      title: 'Steady Cadence',
      description: 'Logged 14 daily habit completions.',
    });
  }

  const store = readStore();
  const newlyAwarded: AchievementBadge[] = [];
  const timestamp = nowIso();

  for (const cand of candidates) {
    if (!existingKeys.has(cand.badgeKey)) {
      const badgeId = sanitizeId(cand.badgeKey);
      if (store.achievements[badgeId]) {
        newlyAwarded.push(store.achievements[badgeId]);
        continue;
      }
      const badge: AchievementBadge = {
        id: badgeId,
        userId: uid || LOCAL_USER_ID,
        badgeKey: cand.badgeKey,
        title: cand.title,
        description: cand.description,
        createdAt: timestamp,
        updatedAt: timestamp,
      };
      store.achievements[badgeId] = badge;
      newlyAwarded.push(badge);
    }
  }

  if (newlyAwarded.length > 0) {
    writeStore(store);
  }

  return [...existingBadges, ...newlyAwarded];
}

// ---------------------------------------------------------------------------
// Export & Local Data Reset
// ---------------------------------------------------------------------------

export async function exportAllUserData(uid: string) {
  const [profile, reviews, goals, habits, habitLogs, insights, coachMessages, journalEntries, achievements] =
    await Promise.all([
      getUserProfile(uid),
      listWeeklyReviews(uid),
      listGoals(uid),
      listHabits(uid),
      listHabitLogs(uid),
      listAiInsights(uid),
      listCoachMessages(uid),
      listJournalEntries(uid),
      listAchievements(uid),
    ]);

  return {
    exportedAt: new Date().toISOString(),
    profile,
    weeklyReviews: reviews,
    goals,
    habits,
    habitLogs,
    aiInsights: insights,
    coachMessages,
    journalEntries,
    achievements,
  };
}

export async function deleteAllUserData(_uid: string): Promise<void> {
  removeRawStorage(STORAGE_KEY);
}

export function computeReviewStreak(reviews: WeeklyReview[], timeZone: string): {
  currentStreak: number;
  longestStreak: number;
} {
  const completedSet = new Set(
    reviews.filter((r) => r.status === 'completed').map((r) => r.weekStart),
  );
  if (completedSet.size === 0) return { currentStreak: 0, longestStreak: 0 };

  const { weekStart, prevWeekStart } = getWeekBoundsForDate(new Date(), timeZone);
  let cursor = completedSet.has(weekStart) ? weekStart : completedSet.has(prevWeekStart) ? prevWeekStart : '';
  let currentStreak = 0;
  while (cursor && completedSet.has(cursor)) {
    currentStreak += 1;
    cursor = addDaysToIsoDate(cursor, -7);
  }

  const sorted = Array.from(completedSet).sort();
  let longest = 0;
  let run = 0;
  let expectedNext = '';
  for (const wk of sorted) {
    if (wk === expectedNext) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longest) longest = run;
    expectedNext = addDaysToIsoDate(wk, 7);
  }

  return { currentStreak, longestStreak: longest };
}
