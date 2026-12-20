import React, { useMemo, useState } from 'react';
import { ArrowUpRight, Calendar as CalendarIcon } from 'lucide-react';
import { computeReviewStreak } from '../lib/dataService';
import { formatGoalStatus, formatReviewStatus } from '../lib/labels';
import {
  addDaysToIsoDate,
  formatShortDate,
  formatWeekRange,
  getWeekBoundsForDate,
} from '../shared/weekUtils';
import type { AiWeeklyInsight, Goal, UserProfile, WeeklyReview } from '../shared/types';

interface CalendarViewProps {
  profile: UserProfile;
  reviews: WeeklyReview[];
  goals: Goal[];
  insights: AiWeeklyInsight[];
  onOpenWeekReview: (weekStart: string) => void;
}

export function CalendarView({
  profile,
  reviews,
  goals,
  insights,
  onOpenWeekReview,
}: CalendarViewProps) {
  const tz = profile.timezone || 'UTC';
  const currentBounds = getWeekBoundsForDate(new Date(), tz);
  const [viewMode, setViewMode] = useState<'weekly' | 'monthly'>('weekly');
  const [inspectedWeek, setInspectedWeek] = useState<string>(currentBounds.weekStart);

  const reviewByWeek = useMemo(() => {
    const map = new Map<string, WeeklyReview>();
    for (const r of reviews) map.set(r.weekStart, r);
    return map;
  }, [reviews]);

  const { currentStreak, longestStreak } = useMemo(
    () => computeReviewStreak(reviews, tz),
    [reviews, tz],
  );

  // Build 13 weeks timeline: 11 past weeks + current week + 1 upcoming week
  const weeksTimeline = useMemo(() => {
    const items: Array<{
      weekStart: string;
      weekEnd: string;
      status: 'completed' | 'draft' | 'skipped' | 'missing' | 'current' | 'upcoming';
      review?: WeeklyReview;
    }> = [];

    for (let offset = -11; offset <= 1; offset += 1) {
      const ws = addDaysToIsoDate(currentBounds.weekStart, offset * 7);
      const we = addDaysToIsoDate(ws, 6);
      const rev = reviewByWeek.get(ws);

      let status: 'completed' | 'draft' | 'skipped' | 'missing' | 'current' | 'upcoming' = 'missing';
      if (rev?.status === 'completed') status = 'completed';
      else if (rev?.status === 'skipped') status = 'skipped';
      else if (rev?.status === 'draft') status = 'draft';
      else if (ws === currentBounds.weekStart) status = 'current';
      else if (ws > currentBounds.weekStart) status = 'upcoming';

      items.push({ weekStart: ws, weekEnd: we, status, review: rev });
    }
    return items.reverse();
  }, [currentBounds.weekStart, reviewByWeek]);

  // Group weeks by month for Monthly View
  const monthlyGroups = useMemo(() => {
    const groups = new Map<string, typeof weeksTimeline>();
    for (const w of weeksTimeline) {
      const [y, m] = w.weekStart.split('-').map(Number);
      const monthLabel = new Intl.DateTimeFormat('en-US', {
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      }).format(new Date(Date.UTC(y, m - 1, 15)));
      const list = groups.get(monthLabel) ?? [];
      list.push(w);
      groups.set(monthLabel, list);
    }
    return Array.from(groups.entries());
  }, [weeksTimeline]);

  const selectedReview = reviewByWeek.get(inspectedWeek);
  const selectedGoals = goals.filter((g) => g.weekStart === inspectedWeek);
  const selectedInsight = insights.find((i) => i.weekStart === inspectedWeek);

  const statusText = (s: string) => {
    switch (s) {
      case 'completed':
        return 'Finished';
      case 'draft':
        return 'In progress';
      case 'skipped':
        return 'Skipped';
      case 'current':
        return 'This week';
      case 'upcoming':
        return 'Up next';
      default:
        return 'Not done yet';
    }
  };

  const statusColor = (s: string) => {
    switch (s) {
      case 'completed':
        return 'text-emerald-700 dark:text-emerald-400';
      case 'draft':
      case 'current':
        return 'text-blue-600 dark:text-blue-400';
      case 'skipped':
        return 'text-slate-500';
      case 'upcoming':
        return 'text-slate-400';
      default:
        return 'text-amber-600 dark:text-amber-400';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Past Weeks
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Streak: <span className="font-mono tabular-nums font-semibold">{currentStreak} weeks</span> · Best: <span className="font-mono tabular-nums font-semibold">{longestStreak} weeks</span> · Finished: <span className="font-mono tabular-nums font-semibold">{reviews.filter((r) => r.status === 'completed').length}</span>
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 self-start">
          <button
            type="button"
            onClick={() => setViewMode('weekly')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              viewMode === 'weekly'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Weekly View
          </button>
          <button
            type="button"
            onClick={() => setViewMode('monthly')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors ${
              viewMode === 'monthly'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            Monthly View
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 space-y-4">
          {viewMode === 'weekly' ? (
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-100 dark:divide-slate-800">
              {weeksTimeline.map((item) => {
                const isSelected = inspectedWeek === item.weekStart;
                return (
                  <button
                    key={item.weekStart}
                    type="button"
                    onClick={() => setInspectedWeek(item.weekStart)}
                    className={`w-full text-left px-5 py-4 flex items-center justify-between gap-4 transition-colors ${
                      isSelected
                        ? 'bg-blue-50/70 dark:bg-blue-950/30'
                        : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        {formatWeekRange(item.weekStart, item.weekEnd)}
                      </div>
                      <div className={`mt-0.5 text-xs font-medium ${statusColor(item.status)}`}>
                        {statusText(item.status)}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums text-xs text-slate-500">
                      {item.review ? `${item.review.productivityScore}/100` : '—'}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="space-y-4">
              {monthlyGroups.map(([monthLabel, weeks]) => (
                <div
                  key={monthLabel}
                  className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5"
                >
                  <h2 className="font-display text-base font-semibold mb-3">{monthLabel}</h2>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {weeks.map((item) => (
                      <button
                        key={item.weekStart}
                        type="button"
                        onClick={() => setInspectedWeek(item.weekStart)}
                        className={`p-3 rounded-lg border text-left transition-colors ${
                          inspectedWeek === item.weekStart
                            ? 'border-blue-600 bg-blue-50/50 dark:bg-blue-950/30'
                            : 'border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <div className="font-mono text-xs font-semibold">
                          {formatShortDate(item.weekStart)} – {formatShortDate(item.weekEnd)}
                        </div>
                        <div className={`mt-1 text-xs ${statusColor(item.status)}`}>
                          {statusText(item.status)}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Historical Week Inspector */}
        <div className="lg:col-span-6">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-5 sticky top-24">
            <div className="flex items-start justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-xs font-mono text-slate-500 flex items-center gap-1.5">
                  <CalendarIcon className="w-3.5 h-3.5" />
                  <span>Week starting {inspectedWeek}</span>
                </div>
                <h2 className="mt-1 font-display text-xl font-semibold">
                  {formatWeekRange(inspectedWeek)}
                </h2>
              </div>

              <button
                type="button"
                onClick={() => onOpenWeekReview(inspectedWeek)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors shrink-0"
              >
                <span>{selectedReview ? 'Open / Edit Review' : 'Start Review'}</span>
                <ArrowUpRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {selectedReview ? (
              <div className="space-y-4 text-sm">
                <div className="flex items-center gap-4 text-xs text-slate-600 dark:text-slate-400 tabular-nums">
                  <span>{formatReviewStatus(selectedReview.status)}</span>
                  <span>·</span>
                  <span>Rating: {selectedReview.weeklyRating}/10</span>
                  <span>·</span>
                  <span>Score: {selectedReview.productivityScore}/100</span>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-500">What went well</div>
                  <p className="mt-1 text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                    {selectedReview.wentWell || 'No notes recorded.'}
                  </p>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-500">What got in the way</div>
                  <p className="mt-1 text-slate-800 dark:text-slate-200 whitespace-pre-wrap">
                    {selectedReview.slipped || 'No notes recorded.'}
                  </p>
                </div>

                {selectedGoals.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-xs font-semibold text-slate-500 mb-2">
                      Goals for this week ({selectedGoals.length})
                    </div>
                    <ul className="space-y-1.5 text-xs">
                      {selectedGoals.map((g) => (
                        <li key={g.id} className="flex items-center justify-between gap-2">
                          <span>{g.title}</span>
                          <span className="text-slate-500 tabular-nums">{formatGoalStatus(g.status)} ({g.progress}%)</span>
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedInsight && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                    <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                      AI Summary
                    </div>
                    <p className="mt-1 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {selectedInsight.weeklySummary}
                    </p>
                  </div>
                )}
              </div>
            ) : (
              <div className="py-8 text-center">
                <p className="text-sm text-slate-600 dark:text-slate-400">
                  No weekly review saved for {formatWeekRange(inspectedWeek)} yet.
                </p>
                <button
                  type="button"
                  onClick={() => onOpenWeekReview(inspectedWeek)}
                  className="mt-4 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  Fill Out This Week
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
