import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Clock,
  Send,
  Sparkles,
} from 'lucide-react';
import {
  addJournalEntry,
  computeReviewStreak,
  saveGoal,
  saveHabit,
  toggleHabitLog,
} from '../lib/dataService';
import { useTheme } from '../lib/ThemeContext';
import { useToast } from '../lib/ToastContext';
import {
  STARTER_HABITS,
  describeScore,
  formatGoalStatus,
  formatReviewStatus,
} from '../lib/labels';
import {
  calculateProductivityScore,
  formatShortDate,
  formatWeekRange,
  getDaysInWeek,
  getLocalDateTimeParts,
  getWeekBoundsForDate,
} from '../shared/weekUtils';
import type {
  AchievementBadge,
  AiWeeklyInsight,
  Goal,
  Habit,
  HabitLog,
  JournalEntry,
  UserProfile,
  WeeklyReview,
} from '../shared/types';
import type { NavSection } from './AppShell';

interface DashboardViewProps {
  uid: string;
  profile: UserProfile;
  reviews: WeeklyReview[];
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  insights: AiWeeklyInsight[];
  journalEntries: JournalEntry[];
  badges: AchievementBadge[];
  onNavigate: (section: NavSection, weekStart?: string) => void;
  onRefresh: () => Promise<void>;
}

export function DashboardView({
  uid,
  profile,
  reviews,
  goals,
  habits,
  habitLogs,
  insights,
  journalEntries,
  badges,
  onNavigate,
  onRefresh,
}: DashboardViewProps) {
  const { showToast } = useToast();
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const tz = profile.timezone || 'UTC';
  const now = new Date();
  const localParts = getLocalDateTimeParts(now, tz);
  const { weekStart, weekEnd, prevWeekStart } = getWeekBoundsForDate(now, tz);
  const weekDays = getDaysInWeek(weekStart);

  const [journalText, setJournalText] = useState('');
  const [savingJournal, setSavingJournal] = useState(false);
  const [addingStarters, setAddingStarters] = useState(false);
  const [showScoreInfo, setShowScoreInfo] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const greeting =
    localParts.hour < 12 ? 'Good morning' : localParts.hour < 17 ? 'Good afternoon' : 'Good evening';

  const currentReview = reviews.find((r) => r.weekStart === weekStart);
  const previousReview = reviews.find((r) => r.weekStart === prevWeekStart);
  const latestInsight = insights[0];

  const activeHabits = habits.filter((h) => !h.archived);
  const weekHabitLogs = habitLogs.filter((l) => l.completed && weekDays.includes(l.date));
  const habitTargetTotal = activeHabits.reduce((sum, h) => sum + h.targetDaysPerWeek, 0);
  const habitPct =
    habitTargetTotal > 0 ? Math.min(100, Math.round((weekHabitLogs.length / habitTargetTotal) * 100)) : 0;

  const todayDoneMap = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const l of habitLogs) {
      if (l.date === localParts.isoDate) {
        map.set(l.habitId, l.completed);
      }
    }
    return map;
  }, [habitLogs, localParts.isoDate]);

  const currentWeekGoals = goals.filter((g) => g.weekStart === weekStart);
  const completedWeekGoals = currentWeekGoals.filter((g) => g.status === 'completed');
  const inProgressWeekGoals = currentWeekGoals.filter((g) => g.status === 'in_progress');
  const completedReviewsCount = reviews.filter((r) => r.status === 'completed').length;

  const liveProductivityScore = calculateProductivityScore({
    weeklyRating: currentReview?.weeklyRating ?? previousReview?.weeklyRating ?? 7,
    completedGoals: completedWeekGoals.length,
    inProgressGoals: inProgressWeekGoals.length,
    totalGoals: currentWeekGoals.length,
    habitCompletions: weekHabitLogs.length,
    habitTargetTotal,
  });

  const { currentStreak, longestStreak } = useMemo(
    () => computeReviewStreak(reviews, tz),
    [reviews, tz],
  );

  const chartData = useMemo(() => {
    const sorted = [...reviews]
      .sort((a, b) => a.weekStart.localeCompare(b.weekStart))
      .slice(-8);
    return sorted.map((r) => ({
      week: formatShortDate(r.weekStart),
      productivity: r.productivityScore,
    }));
  }, [reviews]);

  const recentAchievements = useMemo(() => {
    const items: Array<{ text: string; week: string }> = [];
    for (const r of reviews) {
      for (const ach of r.achievements || []) {
        items.push({ text: ach, week: r.weekStart });
      }
      if (r.biggestAchievement) {
        items.push({ text: r.biggestAchievement, week: r.weekStart });
      }
    }
    return items.slice(0, 5);
  }, [reviews]);

  const showWelcomeGuide =
    completedReviewsCount === 0 || goals.length === 0 || activeHabits.length === 0;

  const handleAddStarterHabits = async () => {
    setAddingStarters(true);
    setActionError(null);
    try {
      const existingNames = new Set(activeHabits.map((h) => h.name.toLowerCase()));
      let addedCount = 0;
      for (const starter of STARTER_HABITS) {
        if (!existingNames.has(starter.name.toLowerCase())) {
          await saveHabit(uid, {
            id: '',
            name: starter.name,
            description: starter.description,
            category: starter.category,
            targetDaysPerWeek: starter.targetDaysPerWeek,
            archived: false,
          });
          addedCount += 1;
        }
      }
      await onRefresh();
      showToast({
        message:
          addedCount > 0
            ? `Added ${addedCount} starter habit${addedCount === 1 ? '' : 's'}!`
            : 'Starter habits are already on your list.',
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not add starter habits.');
    } finally {
      setAddingStarters(false);
    }
  };

  const handleToggleTodayHabit = async (habit: Habit) => {
    setActionError(null);
    try {
      const done = todayDoneMap.get(habit.id) === true;
      await toggleHabitLog(uid, habit.id, localParts.isoDate, !done);
      await onRefresh();
      showToast({ message: done ? `Unchecked "${habit.name}"` : `Checked off "${habit.name}"!` });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update habit.');
    }
  };

  const handleToggleGoal = async (goal: Goal) => {
    setActionError(null);
    try {
      const nextStatus = goal.status === 'completed' ? 'pending' : 'completed';
      await saveGoal(uid, {
        ...goal,
        status: nextStatus,
        progress: nextStatus === 'completed' ? 100 : goal.progress === 100 ? 50 : goal.progress,
      });
      await onRefresh();
      showToast({
        message:
          nextStatus === 'completed'
            ? `Marked "${goal.title}" as done!`
            : `Reopened "${goal.title}".`,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update goal.');
    }
  };

  const handleQuickJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!journalText.trim()) return;
    setSavingJournal(true);
    setActionError(null);
    try {
      await addJournalEntry(uid, weekStart, journalText.trim(), 'Quick Note');
      setJournalText('');
      await onRefresh();
      showToast({ message: 'Note saved for your weekly check-in.' });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save note.');
    } finally {
      setSavingJournal(false);
    }
  };

  const formattedDate = new Intl.DateTimeFormat('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    timeZone: tz,
  }).format(now);

  const isReviewDone = currentReview?.status === 'completed';
  const isReviewInProgress = currentReview?.status === 'draft';
  const habitsDoneToday = activeHabits.filter((h) => todayDoneMap.get(h.id) === true).length;

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <section className="space-y-1">
        <div className="text-sm text-slate-500 dark:text-slate-400">
          {formattedDate} · Week of {formatWeekRange(weekStart, weekEnd)}
        </div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
          {greeting}, {profile.displayName}.
        </h1>
      </section>

      {actionError && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {actionError}
        </div>
      )}

      {/* Dominant Next Step Card */}
      <section
        className={`rounded-xl border p-6 sm:p-7 flex flex-col sm:flex-row sm:items-center justify-between gap-5 ${
          isReviewDone
            ? 'bg-emerald-50/70 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900'
            : 'bg-blue-600 text-white border-blue-600'
        }`}
      >
        <div className="space-y-1.5 max-w-xl">
          <div
            className={`text-xs font-semibold ${
              isReviewDone ? 'text-emerald-700 dark:text-emerald-400' : 'text-blue-100'
            }`}
          >
            {isReviewDone ? 'All caught up' : 'Your next step'}
          </div>
          <h2
            className={`font-display text-xl sm:text-2xl font-bold tracking-tight ${
              isReviewDone ? 'text-slate-900 dark:text-slate-100' : 'text-white'
            }`}
          >
            {isReviewDone
              ? "You're all caught up for this week!"
              : isReviewInProgress
                ? 'Finish your weekly check-in'
                : 'Take 5 minutes for your weekly check-in'}
          </h2>
          <p
            className={`text-sm leading-relaxed ${
              isReviewDone ? 'text-slate-600 dark:text-slate-300' : 'text-blue-50'
            }`}
          >
            {isReviewDone
              ? 'Check off your habits and goals below, or chat with your AI Coach anytime.'
              : 'Answer 3 short questions about your wins, roadblocks, and top 3 goals for next week.'}
          </p>
        </div>

        <button
          type="button"
          onClick={() => onNavigate('review', weekStart)}
          className={`min-h-[48px] inline-flex items-center justify-center gap-2 px-5 py-3 rounded-lg text-sm font-semibold transition-colors whitespace-nowrap shrink-0 ${
            isReviewDone
              ? 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-800'
              : 'bg-white text-blue-700 hover:bg-blue-50'
          }`}
        >
          <span>
            {isReviewDone
              ? 'View or Edit Check-In'
              : isReviewInProgress
                ? 'Continue Check-In'
                : 'Start Check-In'}
          </span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </section>

      {/* First-Time Welcome Guide */}
      {showWelcomeGuide && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <h2 className="font-display text-lg font-semibold text-slate-900 dark:text-slate-100">
                Getting started checklist
              </h2>
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Three quick steps to set up your personal weekly rhythm.
              </p>
            </div>
            {activeHabits.length === 0 && (
              <button
                type="button"
                disabled={addingStarters}
                onClick={handleAddStarterHabits}
                className="min-h-[40px] inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-50 whitespace-nowrap shrink-0"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>{addingStarters ? 'Adding...' : 'Add starter habits'}</span>
              </button>
            )}
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            <div className="py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {activeHabits.length > 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0" />
                )}
                <span className={`text-sm ${activeHabits.length > 0 ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200 font-medium'}`}>
                  Add a couple of simple daily habits
                </span>
              </div>
              {activeHabits.length === 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('habits')}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Open Habits
                </button>
              )}
            </div>

            <div className="py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {goals.length > 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0" />
                )}
                <span className={`text-sm ${goals.length > 0 ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200 font-medium'}`}>
                  Write down your first goal for this week
                </span>
              </div>
              {goals.length === 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('goals')}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Add a Goal
                </button>
              )}
            </div>

            <div className="py-3 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                {completedReviewsCount > 0 ? (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                ) : (
                  <Circle className="w-5 h-5 text-slate-300 dark:text-slate-600 shrink-0" />
                )}
                <span className={`text-sm ${completedReviewsCount > 0 ? 'line-through text-slate-400' : 'text-slate-800 dark:text-slate-200 font-medium'}`}>
                  Finish your first 5-minute weekly check-in
                </span>
              </div>
              {completedReviewsCount === 0 && (
                <button
                  type="button"
                  onClick={() => onNavigate('review', weekStart)}
                  className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
                >
                  Start Now
                </button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Simple Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">This week&apos;s check-in</div>
          <div className="mt-1.5 font-display text-xl font-semibold text-slate-900 dark:text-slate-100">
            {formatReviewStatus(currentReview?.status)}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {currentStreak} week streak · Best: {longestStreak}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Goals done this week</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {completedWeekGoals.length} / {currentWeekGoals.length}
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {currentWeekGoals.length === 0
              ? 'No goals added yet'
              : `${currentWeekGoals.length - completedWeekGoals.length} left to finish`}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Habits this week</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {habitPct}%
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            {weekHabitLogs.length} of {habitTargetTotal || 0} check-offs
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500 dark:text-slate-400">Weekly score</div>
          <div className="mt-1.5 font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-slate-100">
            {liveProductivityScore}
            <span className="text-sm font-normal text-slate-400"> / 100</span>
          </div>
          <div className="mt-1.5 text-xs text-slate-500 dark:text-slate-400">
            {describeScore(liveProductivityScore)}
          </div>
          <button
            type="button"
            onClick={() => setShowScoreInfo((v) => !v)}
            className="mt-2 inline-flex items-center gap-1 text-[11px] font-medium text-blue-600 dark:text-blue-400 hover:underline"
          >
            {showScoreInfo ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
            <span>How is this calculated?</span>
          </button>
          {showScoreInfo && (
            <p className="mt-1.5 text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Combines how you rated your week (40%), finished goals (35%), and checked-off habits (25%).
            </p>
          )}
        </div>
      </section>

      {/* Main Actionable Area: Goals & Today's Habits */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left 7 Cols */}
        <div className="lg:col-span-7 space-y-6">
          {/* This Week's Goals */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold">This week&apos;s goals</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tap any circle to mark it done.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('goals')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                All Goals
              </button>
            </div>

            {currentWeekGoals.length === 0 ? (
              <div className="mt-5 p-6 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  Pick up to 3 simple goals to focus on this week.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('goals')}
                  className="mt-3 min-h-[40px] px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
                >
                  Add a Goal
                </button>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {currentWeekGoals.slice(0, 5).map((goal) => (
                  <div key={goal.id} className="py-3 flex items-start justify-between gap-4">
                    <button
                      type="button"
                      onClick={() => handleToggleGoal(goal)}
                      className="flex items-start gap-3 text-left flex-1 min-w-0 min-h-[36px]"
                    >
                      {goal.status === 'completed' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0 mt-0.5" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-400 hover:text-blue-600 shrink-0 mt-0.5" />
                      )}
                      <div className="min-w-0">
                        <div
                          className={`text-sm font-medium ${
                            goal.status === 'completed'
                              ? 'line-through text-slate-400'
                              : 'text-slate-900 dark:text-slate-100'
                          }`}
                        >
                          {goal.title}
                        </div>
                        <div className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                          {formatGoalStatus(goal.status)}
                          {goal.measurableTarget ? ` · Goal: ${goal.measurableTarget}` : ''}
                        </div>
                      </div>
                    </button>
                    <span className="font-mono tabular-nums text-xs text-slate-500 shrink-0 pt-0.5">
                      {goal.progress}%
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Mid-Week Quick Notes */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="font-display text-lg font-semibold">Quick notes</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Jot down a quick win or thought during the week so your check-in is even easier.
            </p>
            <form onSubmit={handleQuickJournal} className="mt-4 flex gap-2">
              <input
                type="text"
                value={journalText}
                onChange={(e) => setJournalText(e.target.value)}
                placeholder="Example: Great meeting with Sam today..."
                className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600"
              />
              <button
                type="submit"
                disabled={savingJournal || !journalText.trim()}
                className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity shrink-0"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Save</span>
              </button>
            </form>
            {journalEntries.length > 0 && (
              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {journalEntries.slice(0, 3).map((entry) => (
                  <div
                    key={entry.id}
                    className="text-sm text-slate-700 dark:text-slate-300 py-2.5 flex items-start justify-between gap-3"
                  >
                    <span>{entry.content}</span>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">
                      {formatShortDate(entry.weekStart)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Progress Trend Graph */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between gap-4">
              <div>
                <h2 className="font-display text-lg font-semibold">Your progress over time</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Updates automatically after each weekly check-in.
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('analytics')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                See Charts
              </button>
            </div>

            {chartData.length === 0 ? (
              <div className="mt-5 h-44 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 flex items-center justify-center p-6 text-center">
                <p className="text-sm text-slate-500 dark:text-slate-400">
                  Finish your first weekly check-in to start seeing your progress chart.
                </p>
              </div>
            ) : (
              <div className="mt-4 h-52 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={chartData} margin={{ top: 8, right: 12, left: -16, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="week" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                    <Tooltip
                      contentStyle={{
                        borderRadius: '8px',
                        border: isDark ? '1px solid #334155' : '1px solid #e2e8f0',
                        backgroundColor: isDark ? '#0f172a' : '#ffffff',
                        color: isDark ? '#f1f5f9' : '#0f172a',
                        fontSize: '12px',
                      }}
                      labelStyle={{ color: isDark ? '#cbd5e1' : '#334155', marginBottom: '2px' }}
                      itemStyle={{ color: isDark ? '#93c5fd' : '#1d4ed8' }}
                    />
                    <Area
                      type="monotone"
                      dataKey="productivity"
                      name="Weekly Score"
                      stroke="#2563eb"
                      fill="#2563eb"
                      fillOpacity={0.12}
                      strokeWidth={2}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            )}
          </section>
        </div>

        {/* Right 5 Cols */}
        <div className="lg:col-span-5 space-y-6">
          {/* Today's Habits Checklist */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-semibold">Today&apos;s habits</h2>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  {activeHabits.length > 0
                    ? `${habitsDoneToday} of ${activeHabits.length} done today`
                    : 'Tap once a day to keep track'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => onNavigate('habits')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                All Habits
              </button>
            </div>

            {activeHabits.length === 0 ? (
              <div className="mt-4 p-5 rounded-lg border border-dashed border-slate-200 dark:border-slate-800 text-center space-y-3">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  No daily habits yet. Start with 3 easy ones in one click.
                </p>
                <button
                  type="button"
                  disabled={addingStarters}
                  onClick={handleAddStarterHabits}
                  className="min-h-[40px] px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                >
                  {addingStarters ? 'Adding...' : 'Add starter habits'}
                </button>
              </div>
            ) : (
              <div className="mt-4 divide-y divide-slate-100 dark:divide-slate-800">
                {activeHabits.map((h) => {
                  const done = todayDoneMap.get(h.id) === true;
                  return (
                    <button
                      key={h.id}
                      type="button"
                      onClick={() => handleToggleTodayHabit(h)}
                      className="w-full py-3 flex items-center gap-3 text-left min-h-[48px] hover:opacity-90 transition-opacity"
                    >
                      <span
                        className={`w-6 h-6 rounded-md inline-flex items-center justify-center border shrink-0 transition-colors ${
                          done
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-300 dark:border-slate-600 text-transparent'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                      </span>
                      <span
                        className={`text-sm font-medium flex-1 min-w-0 truncate ${
                          done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {h.name}
                      </span>
                      <span className="text-xs text-slate-400 shrink-0 tabular-nums">
                        {h.targetDaysPerWeek}d/wk
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </section>

          {/* Latest AI Summary */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold">Latest AI feedback</h2>
              <button
                type="button"
                onClick={() => onNavigate('coach')}
                className="text-xs font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                Open AI Coach
              </button>
            </div>
            {latestInsight ? (
              <div className="mt-4 space-y-3 text-sm">
                <div className="text-xs text-slate-500 dark:text-slate-400">
                  From week of {formatShortDate(latestInsight.weekStart)}
                </div>
                <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                  {latestInsight.weeklySummary}
                </p>
                {latestInsight.recommendations.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                      One tip to try
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {latestInsight.recommendations[0]}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <p className="mt-3 text-sm text-slate-500 dark:text-slate-400 leading-relaxed">
                After your first weekly check-in, you&apos;ll get a friendly summary and practical tips right here.
              </p>
            )}
          </section>

          {/* Reminder & Recent Wins */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display text-lg font-semibold">Reminder & wins</h2>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap shrink-0"
              >
                Change
              </button>
            </div>
            <div className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300">
              <Clock className="w-4 h-4 text-blue-600 shrink-0" />
              <span>
                Every {profile.reminderDay} at {profile.reminderTime}
              </span>
            </div>

            {recentAchievements.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Recent wins
                </div>
                <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {recentAchievements.map((item, i) => (
                    <li key={`${item.week}-${i}`} className="flex items-start justify-between gap-2">
                      <span>{item.text}</span>
                      <span className="font-mono text-[11px] text-slate-400 shrink-0">
                        {formatShortDate(item.week)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {badges.length > 0 && (
              <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
                  Milestones unlocked ({badges.length})
                </div>
                <div className="space-y-1.5 text-xs text-slate-700 dark:text-slate-300">
                  {badges.slice(0, 3).map((b) => (
                    <div key={b.id}>
                      <span className="font-semibold">{b.title}</span> — {b.description}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
}
