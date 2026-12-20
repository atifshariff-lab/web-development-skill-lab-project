import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { useTheme } from '../lib/ThemeContext';
import { addDaysToIsoDate, formatShortDate, getLocalDateTimeParts } from '../shared/weekUtils';
import type {
  AchievementBadge,
  Goal,
  Habit,
  HabitLog,
  UserProfile,
  WeeklyReview,
} from '../shared/types';

interface AnalyticsViewProps {
  profile: UserProfile;
  reviews: WeeklyReview[];
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  badges: AchievementBadge[];
}

type Horizon = '7d' | 'monthly' | 'quarterly' | 'yearly';

export function AnalyticsView({
  profile,
  reviews,
  goals,
  habits,
  habitLogs,
  badges,
}: AnalyticsViewProps) {
  const { resolvedTheme } = useTheme();
  const isDark = resolvedTheme === 'dark';
  const tooltipStyle = {
    contentStyle: {
      borderRadius: '8px',
      border: isDark ? '1px solid #334155' : '1px solid #e2e8f0',
      backgroundColor: isDark ? '#0f172a' : '#ffffff',
      color: isDark ? '#f1f5f9' : '#0f172a',
      fontSize: '12px',
    },
    labelStyle: { color: isDark ? '#cbd5e1' : '#334155', marginBottom: '2px' },
    cursor: { fill: isDark ? 'rgba(148,163,184,0.1)' : 'rgba(148,163,184,0.16)' },
  };
  const [horizon, setHorizon] = useState<Horizon>('quarterly');
  const [showFormulas, setShowFormulas] = useState(false);
  const tz = profile.timezone || 'UTC';
  const todayIso = getLocalDateTimeParts(new Date(), tz).isoDate;

  const cutoffDate = useMemo(() => {
    switch (horizon) {
      case '7d':
        return addDaysToIsoDate(todayIso, -7);
      case 'monthly':
        return addDaysToIsoDate(todayIso, -31);
      case 'quarterly':
        return addDaysToIsoDate(todayIso, -92);
      case 'yearly':
        return addDaysToIsoDate(todayIso, -365);
    }
  }, [horizon, todayIso]);

  const filteredReviews = useMemo(() => {
    return [...reviews]
      .filter((r) => r.weekStart >= cutoffDate)
      .sort((a, b) => a.weekStart.localeCompare(b.weekStart));
  }, [reviews, cutoffDate]);

  const filteredGoals = useMemo(
    () => goals.filter((g) => g.weekStart >= cutoffDate),
    [goals, cutoffDate],
  );

  const completedGoalsCount = filteredGoals.filter((g) => g.status === 'completed').length;
  const unfinishedGoalsCount = filteredGoals.filter((g) => g.status !== 'completed').length;
  const goalCompletionRate =
    filteredGoals.length > 0 ? Math.round((completedGoalsCount / filteredGoals.length) * 100) : 0;

  const reviewCompletionRate = useMemo(() => {
    if (filteredReviews.length === 0) return 0;
    const completed = filteredReviews.filter((r) => r.status === 'completed').length;
    return Math.round((completed / filteredReviews.length) * 100);
  }, [filteredReviews]);

  const avgProductivity = useMemo(() => {
    if (filteredReviews.length === 0) return 0;
    const sum = filteredReviews.reduce((acc, r) => acc + r.productivityScore, 0);
    return Math.round(sum / filteredReviews.length);
  }, [filteredReviews]);

  // Week-over-week delta
  const sortedAllReviews = useMemo(
    () => [...reviews].sort((a, b) => b.weekStart.localeCompare(a.weekStart)),
    [reviews],
  );
  const latestRev = sortedAllReviews[0];
  const prevRev = sortedAllReviews[1];
  const wowProductivityDelta =
    latestRev && prevRev ? latestRev.productivityScore - prevRev.productivityScore : null;
  const wowRatingDelta = latestRev && prevRev ? latestRev.weeklyRating - prevRev.weeklyRating : null;

  // Chart 1: Weekly Productivity & Rating Trend
  const trendData = useMemo(() => {
    return filteredReviews.map((r) => ({
      week: formatShortDate(r.weekStart),
      productivity: r.productivityScore,
      rating: r.weeklyRating,
      energy: r.energyLevel,
    }));
  }, [filteredReviews]);

  // Chart 2: Monthly Productivity Aggregation
  const monthlyData = useMemo(() => {
    const map = new Map<string, { sum: number; count: number; goalsDone: number; goalsTotal: number }>();
    for (const r of filteredReviews) {
      const ym = r.weekStart.slice(0, 7);
      const entry = map.get(ym) ?? { sum: 0, count: 0, goalsDone: 0, goalsTotal: 0 };
      entry.sum += r.productivityScore;
      entry.count += 1;
      map.set(ym, entry);
    }
    for (const g of filteredGoals) {
      const ym = g.weekStart.slice(0, 7);
      const entry = map.get(ym) ?? { sum: 0, count: 0, goalsDone: 0, goalsTotal: 0 };
      entry.goalsTotal += 1;
      if (g.status === 'completed') entry.goalsDone += 1;
      map.set(ym, entry);
    }
    return Array.from(map.entries())
      .sort((a, b) => a[0].localeCompare(b[0]))
      .map(([month, stats]) => ({
        month,
        avgProductivity: stats.count > 0 ? Math.round(stats.sum / stats.count) : 0,
        goalsDone: stats.goalsDone,
        goalsRemaining: stats.goalsTotal - stats.goalsDone,
      }));
  }, [filteredReviews, filteredGoals]);

  // Chart 3: Habit Consistency
  const habitData = useMemo(() => {
    const active = habits.filter((h) => !h.archived);
    return active.map((h) => {
      const logs = habitLogs.filter(
        (l) => l.habitId === h.id && l.completed && l.date >= cutoffDate,
      );
      return {
        name: h.name.slice(0, 18),
        completions: logs.length,
      };
    });
  }, [habits, habitLogs, cutoffDate]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Progress Charts
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            See how your weeks, goals, and habits are trending over time.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 self-start overflow-x-auto max-w-full">
          {(
            [
              { id: '7d', label: 'Last 7 days' },
              { id: 'monthly', label: 'Last month' },
              { id: 'quarterly', label: 'Last 3 months' },
              { id: 'yearly', label: 'Last year' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setHorizon(item.id)}
              className={`min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                horizon === item.id
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* KPI Summary Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">Avg Productivity Score</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold">
            {avgProductivity} <span className="text-sm font-normal text-slate-400">/ 100</span>
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500">
            {wowProductivityDelta !== null
              ? `WoW: ${wowProductivityDelta >= 0 ? '+' : ''}${wowProductivityDelta} pts`
              : 'Needs 2+ weeks for WoW'}
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">Goal Completion Rate</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold">{goalCompletionRate}%</div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
            {completedGoalsCount} completed · {unfinishedGoalsCount} unfinished
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">Review Completion Rate</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold">
            {reviewCompletionRate}%
          </div>
          <div className="mt-1 text-xs font-mono tabular-nums text-slate-500">
            {filteredReviews.length} review record(s) in range
          </div>
        </div>

        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5">
          <div className="text-xs text-slate-500">Latest Weekly Rating</div>
          <div className="mt-2 font-mono tabular-nums text-2xl font-semibold">
            {latestRev ? `${latestRev.weeklyRating}/10` : '—'}
          </div>
          <div className="mt-1 text-xs font-mono text-slate-500">
            {wowRatingDelta !== null
              ? `WoW: ${wowRatingDelta >= 0 ? '+' : ''}${wowRatingDelta} rating`
              : 'Log 2 weeks for comparison'}
          </div>
        </div>
      </section>

      {/* Charts Grid */}
      {filteredReviews.length === 0 && filteredGoals.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 rounded-xl p-12 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No saved reviews or goals found in this timeframe yet. Complete a weekly review to see live analytics charts.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Weekly Productivity Trend */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="font-display text-lg font-semibold">Weekly Productivity Trend</h2>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="week" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <Tooltip {...tooltipStyle} />
                  <Area
                    type="monotone"
                    dataKey="productivity"
                    name="Productivity"
                    stroke="#2563eb"
                    fill="#2563eb"
                    fillOpacity={0.14}
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Weekly Ratings & Energy */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="font-display text-lg font-semibold">Weekly Rating vs Energy Level</h2>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={trendData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="week" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <YAxis domain={[0, 10]} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <Tooltip {...tooltipStyle} />
                  <Legend />
                  <Line type="monotone" dataKey="rating" name="Rating (1-10)" stroke="#2563eb" strokeWidth={2} />
                  <Line type="monotone" dataKey="energy" name="Energy (1-10)" stroke="#16a34a" strokeWidth={2} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Monthly Completed vs Unfinished Goals */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="font-display text-lg font-semibold">Completed vs Unfinished Goals by Month</h2>
            <div className="mt-4 h-64">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={monthlyData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                  <XAxis dataKey="month" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                  <Tooltip {...tooltipStyle} />
                  <Legend />
                  <Bar dataKey="goalsDone" name="Completed" fill="#16a34a" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="goalsRemaining" name="Unfinished" fill="#d97706" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

          {/* Habit Consistency */}
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
            <h2 className="font-display text-lg font-semibold">Habit Completions in Range</h2>
            {habitData.length === 0 ? (
              <div className="mt-6 h-56 flex items-center justify-center text-xs text-slate-500">
                Add habits to visualize completion counts here.
              </div>
            ) : (
              <div className="mt-4 h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={habitData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.2)" />
                    <XAxis dataKey="name" tick={{ fontSize: 11 }} stroke="#94a3b8" />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11 }} stroke="#94a3b8" />
                    <Tooltip {...tooltipStyle} />
                    <Bar dataKey="completions" name="Days Completed" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Formula Documentation & Milestones */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <button
            type="button"
            onClick={() => setShowFormulas((v) => !v)}
            className="w-full flex items-center justify-between gap-2 text-left"
          >
            <h2 className="font-display text-lg font-semibold">How are these numbers calculated?</h2>
            {showFormulas ? (
              <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
            ) : (
              <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
            )}
          </button>
          {showFormulas && (
            <div className="mt-4 space-y-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              <p>
                <strong className="text-slate-900 dark:text-slate-200">Weekly Score (0–100):</strong>{' '}
                Combines your self-rating (40%), finished goals (35%), and checked-off habits (25%).
              </p>
              <p>
                <strong className="text-slate-900 dark:text-slate-200">Goals Done %:</strong>{' '}
                Finished goals divided by total goals in this time range.
              </p>
              <p>
                <strong className="text-slate-900 dark:text-slate-200">Check-Ins Done %:</strong>{' '}
                Finished weekly check-ins divided by all check-in records in this time range.
              </p>
            </div>
          )}
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="font-display text-lg font-semibold">Personal Growth Milestones</h2>
          {badges.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              Milestones unlock automatically as you log reviews, complete goals, and build habit streaks.
            </p>
          ) : (
            <ul className="mt-3 space-y-2 text-xs">
              {badges.map((b) => (
                <li
                  key={b.id}
                  className="p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800"
                >
                  <div className="font-semibold text-slate-900 dark:text-slate-100">{b.title}</div>
                  <div className="text-slate-500">{b.description}</div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </div>
  );
}
