import React, { useMemo, useState } from 'react';
import { Download, FileSpreadsheet, Printer } from 'lucide-react';
import { jsPDF } from 'jspdf';
import { formatReviewStatus } from '../lib/labels';
import { escapeCsvCell } from '../shared/csvUtils';
import { addDaysToIsoDate, formatWeekRange, getLocalDateTimeParts } from '../shared/weekUtils';
import type {
  AiWeeklyInsight,
  Goal,
  Habit,
  HabitLog,
  UserProfile,
  WeeklyReview,
} from '../shared/types';

interface ReportsViewProps {
  profile: UserProfile;
  reviews: WeeklyReview[];
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  insights: AiWeeklyInsight[];
}

type ReportPeriod = 'weekly' | 'monthly' | 'quarterly' | 'annual';

export function ReportsView({
  profile,
  reviews,
  goals,
  habits,
  habitLogs,
  insights,
}: ReportsViewProps) {
  const [period, setPeriod] = useState<ReportPeriod>('monthly');
  const tz = profile.timezone || 'UTC';
  const todayIso = getLocalDateTimeParts(new Date(), tz).isoDate;

  const cutoffDate = useMemo(() => {
    switch (period) {
      case 'weekly':
        return addDaysToIsoDate(todayIso, -7);
      case 'monthly':
        return addDaysToIsoDate(todayIso, -31);
      case 'quarterly':
        return addDaysToIsoDate(todayIso, -92);
      case 'annual':
        return addDaysToIsoDate(todayIso, -365);
    }
  }, [period, todayIso]);

  const periodReviews = useMemo(
    () =>
      [...reviews]
        .filter((r) => r.weekStart >= cutoffDate)
        .sort((a, b) => b.weekStart.localeCompare(a.weekStart)),
    [reviews, cutoffDate],
  );

  const periodGoals = useMemo(
    () => goals.filter((g) => g.weekStart >= cutoffDate),
    [goals, cutoffDate],
  );

  const periodInsights = useMemo(
    () => insights.filter((i) => i.weekStart >= cutoffDate),
    [insights, cutoffDate],
  );

  const periodHabitLogs = useMemo(
    () => habitLogs.filter((l) => l.completed && l.date >= cutoffDate),
    [habitLogs, cutoffDate],
  );

  const summaryStats = useMemo(() => {
    const completedReviews = periodReviews.filter((r) => r.status === 'completed').length;
    const avgScore =
      periodReviews.length > 0
        ? Math.round(periodReviews.reduce((s, r) => s + r.productivityScore, 0) / periodReviews.length)
        : 0;
    const avgRating =
      periodReviews.length > 0
        ? (periodReviews.reduce((s, r) => s + r.weeklyRating, 0) / periodReviews.length).toFixed(1)
        : '—';
    const completedGoals = periodGoals.filter((g) => g.status === 'completed').length;

    return {
      completedReviews,
      avgScore,
      avgRating,
      completedGoals,
      totalGoals: periodGoals.length,
      habitCompletions: periodHabitLogs.length,
    };
  }, [periodReviews, periodGoals, periodHabitLogs]);

  const handleExportCsv = () => {
    const headers = [
      'Week Start',
      'Week End',
      'Status',
      'Weekly Rating',
      'Energy Level',
      'Mood',
      'Productivity Score',
      'What Went Well',
      'What Slipped',
      'Biggest Achievement',
      'Biggest Lesson',
    ];
    const rows = periodReviews.map((r) =>
      [
        r.weekStart,
        r.weekEnd,
        formatReviewStatus(r.status),
        r.weeklyRating,
        r.energyLevel,
        r.mood,
        r.productivityScore,
        r.wentWell,
        r.slipped,
        r.biggestAchievement,
        r.biggestLesson,
      ]
        .map(escapeCsvCell)
        .join(','),
    );

    const csv = [headers.map(escapeCsvCell).join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `weekly-review-${period}-report-${todayIso}.csv`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleExportPdf = () => {
    const doc = new jsPDF({ unit: 'pt', format: 'letter' });
    let y = 50;
    const lineHeight = 16;
    const maxWidth = 510;

    const addLine = (text: string, size = 10, bold = false) => {
      doc.setFont('helvetica', bold ? 'bold' : 'normal');
      doc.setFontSize(size);
      const lines = doc.splitTextToSize(text, maxWidth) as string[];
      for (const l of lines) {
        if (y > 730) {
          doc.addPage();
          y = 50;
        }
        doc.text(l, 50, y);
        y += lineHeight;
      }
    };

    addLine(`Weekly Review — ${period.toUpperCase()} PROGRESS REPORT`, 16, true);
    addLine(`Member: ${profile.displayName} (${profile.email}) | Generated: ${todayIso}`, 10, false);
    y += 8;
    addLine(
      `Summary: ${summaryStats.completedReviews} completed reviews | Avg Productivity: ${summaryStats.avgScore}/100 | Avg Rating: ${summaryStats.avgRating}/10 | Goals: ${summaryStats.completedGoals}/${summaryStats.totalGoals} | Habit Logs: ${summaryStats.habitCompletions}`,
      10,
      true,
    );
    y += 12;

    if (periodReviews.length === 0) {
      addLine('No weekly reviews recorded in this period yet.', 10, false);
    } else {
      for (const r of periodReviews) {
        addLine(`Week of ${formatWeekRange(r.weekStart, r.weekEnd)} — Status: ${formatReviewStatus(r.status)} | Score: ${r.productivityScore}/100 | Rating: ${r.weeklyRating}/10`, 11, true);
        if (r.wentWell) addLine(`Went well: ${r.wentWell}`, 9.5, false);
        if (r.slipped) addLine(`Slipped: ${r.slipped}`, 9.5, false);
        if (r.biggestAchievement) addLine(`Biggest win: ${r.biggestAchievement}`, 9.5, false);
        if (r.biggestLesson) addLine(`Biggest lesson: ${r.biggestLesson}`, 9.5, false);
        const ins = periodInsights.find((i) => i.weekStart === r.weekStart);
        if (ins?.recommendations?.length) {
          addLine(`AI Recommendations: ${ins.recommendations.join(' | ')}`, 9.5, false);
        }
        y += 8;
      }
    }

    doc.save(`weekly-review-${period}-report-${todayIso}.pdf`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800 no-print">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Print & Downloads
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Save a tidy PDF summary, download a spreadsheet, or print a copy for yourself.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportPdf}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Download PDF summary</span>
          </button>
          <button
            type="button"
            onClick={handleExportCsv}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <FileSpreadsheet className="w-3.5 h-3.5" />
            <span>Download spreadsheet (CSV)</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <Printer className="w-3.5 h-3.5" />
            <span>Print page</span>
          </button>
        </div>
      </div>

      {/* Period Filter */}
      <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 w-fit no-print overflow-x-auto max-w-full">
        {(
          [
            { id: 'weekly', label: 'This week' },
            { id: 'monthly', label: 'Last month' },
            { id: 'quarterly', label: 'Last 3 months' },
            { id: 'annual', label: 'Last year' },
          ] as const
        ).map((p) => (
          <button
            key={p.id}
            type="button"
            onClick={() => setPeriod(p.id)}
            className={`min-h-[34px] px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
              period === p.id
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {p.label}
          </button>
        ))}
      </div>

      {/* Printable Report Canvas */}
      <article className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-10 space-y-8">
        <header className="pb-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <div className="text-xs text-slate-500">
              {period === 'weekly'
                ? 'This week'
                : period === 'monthly'
                  ? 'Last month'
                  : period === 'quarterly'
                    ? 'Last 3 months'
                    : 'Last year'}{' '}
              summary
            </div>
            <h2 className="mt-1 font-display text-2xl font-bold">
              {profile.displayName} — Progress Summary
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Period: {cutoffDate} to {todayIso} · Timezone: {tz}
            </p>
          </div>
          <div className="font-mono text-xs text-slate-500">
            Active Habits: {habits.filter((h) => !h.archived).length}
          </div>
        </header>

        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">Reviews Completed</div>
            <div className="mt-1 font-mono tabular-nums text-xl font-semibold">
              {summaryStats.completedReviews}
            </div>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">Avg Productivity</div>
            <div className="mt-1 font-mono tabular-nums text-xl font-semibold">
              {summaryStats.avgScore}/100
            </div>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">Goals Completed</div>
            <div className="mt-1 font-mono tabular-nums text-xl font-semibold">
              {summaryStats.completedGoals}/{summaryStats.totalGoals}
            </div>
          </div>
          <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
            <div className="text-xs text-slate-500">Habit Completions</div>
            <div className="mt-1 font-mono tabular-nums text-xl font-semibold">
              {summaryStats.habitCompletions}
            </div>
          </div>
        </section>

        <section className="space-y-4">
          <h3 className="font-display text-lg font-semibold">Weekly Review Breakdown</h3>
          {periodReviews.length === 0 ? (
            <p className="text-sm text-slate-500">
              No weekly reviews saved within this period yet.
            </p>
          ) : (
            <div className="space-y-4">
              {periodReviews.map((r) => {
                const insight = periodInsights.find((i) => i.weekStart === r.weekStart);
                return (
                  <div
                    key={r.id}
                    className="p-5 rounded-lg border border-slate-200 dark:border-slate-800 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="font-semibold text-sm">
                        {formatWeekRange(r.weekStart, r.weekEnd)}
                      </div>
                      <div className="font-mono tabular-nums text-xs text-slate-500">
                        {formatReviewStatus(r.status)} · Rating {r.weeklyRating}/10 · Score {r.productivityScore}/100
                      </div>
                    </div>
                    {r.wentWell && (
                      <p className="text-xs text-slate-700 dark:text-slate-300">
                        <strong className="font-semibold">Went well:</strong> {r.wentWell}
                      </p>
                    )}
                    {r.slipped && (
                      <p className="text-xs text-slate-700 dark:text-slate-300">
                        <strong className="font-semibold">Slipped:</strong> {r.slipped}
                      </p>
                    )}
                    {insight && (
                      <div className="pt-2 border-t border-slate-100 dark:border-slate-800 text-xs text-slate-600 dark:text-slate-400">
                        <strong className="text-blue-600 dark:text-blue-400">AI Summary:</strong>{' '}
                        {insight.weeklySummary}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </article>
    </div>
  );
}
