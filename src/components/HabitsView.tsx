import React, { useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Edit3,
  Plus,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { deleteHabit, saveHabit, toggleHabitLog } from '../lib/dataService';
import { useToast } from '../lib/ToastContext';
import { QUICK_HABIT_IDEAS } from '../lib/labels';
import {
  addDaysToIsoDate,
  formatShortDate,
  formatWeekRange,
  getDaysInWeek,
  getLocalDateTimeParts,
  getWeekBoundsForDate,
} from '../shared/weekUtils';
import type { Habit, HabitLog, UserProfile } from '../shared/types';

interface HabitsViewProps {
  uid: string;
  profile: UserProfile;
  habits: Habit[];
  habitLogs: HabitLog[];
  onRefresh: () => Promise<void>;
}

const DAY_LABELS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function computeHabitStreaks(habitId: string, logs: HabitLog[], todayIso: string): {
  current: number;
  longest: number;
} {
  const completedDates = new Set(
    logs.filter((l) => l.habitId === habitId && l.completed).map((l) => l.date),
  );
  if (completedDates.size === 0) return { current: 0, longest: 0 };

  let cursor = completedDates.has(todayIso)
    ? todayIso
    : completedDates.has(addDaysToIsoDate(todayIso, -1))
      ? addDaysToIsoDate(todayIso, -1)
      : '';
  let current = 0;
  while (cursor && completedDates.has(cursor)) {
    current += 1;
    cursor = addDaysToIsoDate(cursor, -1);
  }

  const sorted = Array.from(completedDates).sort();
  let longest = 0;
  let run = 0;
  let expectedNext = '';
  for (const d of sorted) {
    if (d === expectedNext) {
      run += 1;
    } else {
      run = 1;
    }
    if (run > longest) longest = run;
    expectedNext = addDaysToIsoDate(d, 1);
  }

  return { current, longest };
}

export function HabitsView({ uid, profile, habits, habitLogs, onRefresh }: HabitsViewProps) {
  const { showToast } = useToast();
  const tz = profile.timezone || 'UTC';
  const currentBounds = getWeekBoundsForDate(new Date(), tz);
  const todayIso = getLocalDateTimeParts(new Date(), tz).isoDate;

  const [selectedWeekStart, setSelectedWeekStart] = useState(currentBounds.weekStart);
  const [showForm, setShowForm] = useState(false);
  const [showIdeas, setShowIdeas] = useState(false);
  const [editingHabitId, setEditingHabitId] = useState<string | null>(null);

  // One-line quick add
  const [quickName, setQuickName] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);

  // Full form states
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Wellness');
  const [targetDaysPerWeek, setTargetDaysPerWeek] = useState(5);
  const [saving, setSaving] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const weekDays = getDaysInWeek(selectedWeekStart);
  const activeHabits = habits.filter((h) => !h.archived);

  const logLookup = useMemo(() => {
    const map = new Map<string, boolean>();
    for (const l of habitLogs) {
      map.set(`${l.habitId}_${l.date}`, l.completed);
    }
    return map;
  }, [habitLogs]);

  const last28Days = useMemo(() => {
    return Array.from({ length: 28 }, (_, i) => addDaysToIsoDate(todayIso, i - 27));
  }, [todayIso]);

  const weeklySummary = useMemo(() => {
    const totalTarget = activeHabits.reduce((sum, h) => sum + h.targetDaysPerWeek, 0);
    const totalDone = activeHabits.reduce(
      (sum, h) => sum + weekDays.filter((d) => logLookup.get(`${h.id}_${d}`) === true).length,
      0,
    );
    const pct = totalTarget > 0 ? Math.min(100, Math.round((totalDone / totalTarget) * 100)) : 0;
    return { totalTarget, totalDone, pct };
  }, [activeHabits, weekDays, logLookup]);

  const resetForm = () => {
    setEditingHabitId(null);
    setName('');
    setDescription('');
    setCategory('Wellness');
    setTargetDaysPerWeek(5);
    setShowForm(false);
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickName.trim()) return;
    setQuickSaving(true);
    setActionError(null);
    try {
      const added = quickName.trim();
      await saveHabit(uid, {
        id: '',
        name: added,
        description: '',
        category: 'Daily',
        targetDaysPerWeek: 5,
        archived: false,
      });
      setQuickName('');
      await onRefresh();
      showToast({ message: `Added habit "${added}"` });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not add habit.');
    } finally {
      setQuickSaving(false);
    }
  };

  const handleAddIdea = async (idea: { name: string; category: string; targetDaysPerWeek: number }) => {
    setActionError(null);
    try {
      await saveHabit(uid, {
        id: '',
        name: idea.name,
        description: '',
        category: idea.category,
        targetDaysPerWeek: idea.targetDaysPerWeek,
        archived: false,
      });
      await onRefresh();
      showToast({ message: `Added "${idea.name}"` });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not add habit idea.');
    }
  };

  const handleSaveHabit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setActionError(null);
    try {
      const wasEditing = Boolean(editingHabitId);
      await saveHabit(uid, {
        id: editingHabitId || '',
        name: name.trim(),
        description,
        category: category || 'Daily',
        targetDaysPerWeek,
        archived: false,
      });
      resetForm();
      await onRefresh();
      showToast({ message: wasEditing ? 'Habit updated!' : 'Habit added!' });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save habit.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleDay = async (habitId: string, date: string) => {
    setActionError(null);
    try {
      const currentlyDone = logLookup.get(`${habitId}_${date}`) === true;
      await toggleHabitLog(uid, habitId, date, !currentlyDone);
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update habit.');
    }
  };

  const handleDeleteWithUndo = async (h: Habit) => {
    setActionError(null);
    const snapshot = { ...h };
    try {
      await deleteHabit(uid, h.id);
      await onRefresh();
      showToast({
        message: `Removed "${snapshot.name}"`,
        actionLabel: 'Undo',
        onAction: async () => {
          try {
            await saveHabit(uid, {
              id: snapshot.id,
              name: snapshot.name,
              description: snapshot.description || '',
              category: snapshot.category || 'Daily',
              targetDaysPerWeek: snapshot.targetDaysPerWeek,
              archived: false,
            });
            await onRefresh();
            showToast({ message: `Restored "${snapshot.name}"` });
          } catch (restoreErr) {
            setActionError(restoreErr instanceof Error ? restoreErr.message : 'Could not undo delete.');
          }
        },
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not remove habit.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Daily Habits
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Tap any day&apos;s box to check off a habit. Small daily steps add up fast.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          {activeHabits.length > 0 && (
            <button
              type="button"
              onClick={() => setShowIdeas((v) => !v)}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{showIdeas ? 'Hide ideas' : 'Need ideas?'}</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              if (showForm && !editingHabitId) {
                setShowForm(false);
              } else {
                resetForm();
                setShowForm(true);
              }
            }}
            className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            <span>{showForm && !editingHabitId ? 'Hide full options' : 'Full options'}</span>
          </button>
        </div>
      </div>

      {actionError && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-sm text-red-700 dark:text-red-300">
          {actionError}
        </div>
      )}

      {/* One-line Quick Add */}
      <form
        onSubmit={handleQuickAdd}
        className="flex flex-col sm:flex-row gap-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3"
      >
        <input
          type="text"
          value={quickName}
          onChange={(e) => setQuickName(e.target.value)}
          placeholder="Type a daily habit (like Drink water) and press Enter..."
          className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 text-sm rounded-lg border border-transparent bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
        <button
          type="submit"
          disabled={quickSaving || !quickName.trim()}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{quickSaving ? 'Adding...' : 'Add Habit'}</span>
        </button>
      </form>

      {/* One-Click Habit Ideas */}
      {(activeHabits.length === 0 || showIdeas) && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
          <div className="text-xs font-medium text-slate-500 dark:text-slate-400">
            One-click starter ideas — tap to add:
          </div>
          <div className="flex flex-wrap gap-2">
            {QUICK_HABIT_IDEAS.map((idea) => {
              const exists = activeHabits.some((h) => h.name.toLowerCase() === idea.name.toLowerCase());
              return (
                <button
                  key={idea.name}
                  type="button"
                  disabled={exists}
                  onClick={() => handleAddIdea(idea)}
                  className={`min-h-[40px] px-3.5 py-2 rounded-lg border text-xs font-medium transition-colors ${
                    exists
                      ? 'border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 cursor-default'
                      : 'border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                  }`}
                >
                  {exists ? `Added: ${idea.name}` : `+ ${idea.name} (${idea.targetDaysPerWeek}d/wk)`}
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Full Create / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSaveHabit}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold">
            {editingHabitId ? 'Edit Habit' : 'Add Habit with Full Options'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Habit name</label>
              <input
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Example: 20-minute walk"
                className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Area</label>
              <input
                type="text"
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                placeholder="Health, Focus, Learning..."
                className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Days per week goal</label>
              <select
                value={targetDaysPerWeek}
                onChange={(e) => setTargetDaysPerWeek(Number(e.target.value))}
                className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              >
                {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                  <option key={d} value={d}>
                    {d} day{d === 1 ? '' : 's'} a week
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium mb-1">Reminder note (optional)</label>
            <input
              type="text"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="When you plan to do it, e.g., Right after breakfast"
              className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={resetForm}
              className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
            >
              {saving ? 'Saving...' : editingHabitId ? 'Save Changes' : 'Save Habit'}
            </button>
          </div>
        </form>
      )}

      {/* Week Switcher & Summary */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedWeekStart(addDaysToIsoDate(selectedWeekStart, -7))}
            aria-label="Previous week"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="text-sm font-semibold px-1 whitespace-nowrap">
            {formatWeekRange(selectedWeekStart)}
          </span>
          <button
            type="button"
            onClick={() => setSelectedWeekStart(addDaysToIsoDate(selectedWeekStart, 7))}
            aria-label="Next week"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => setSelectedWeekStart(currentBounds.weekStart)}
            className="min-h-[40px] ml-1 px-3 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 whitespace-nowrap"
          >
            This Week
          </button>
        </div>

        <div className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
          This week:{' '}
          <span className="font-semibold text-slate-900 dark:text-slate-100">
            {weeklySummary.pct}%
          </span>{' '}
          ({weeklySummary.totalDone}/{weeklySummary.totalTarget} check-offs)
        </div>
      </div>

      {/* Weekly Habit Matrix */}
      {activeHabits.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No habits yet — type one above or tap any idea to get started.
          </p>
        </div>
      ) : (
        <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl overflow-x-auto">
          <table className="w-full text-left border-collapse min-w-[680px]">
            <thead>
              <tr className="border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500">
                <th className="py-3.5 px-4 font-medium">Habit</th>
                {weekDays.map((d, idx) => (
                  <th key={d} className="py-3.5 px-2 text-center font-medium">
                    <div>{DAY_LABELS[idx]}</div>
                    <div className="font-mono text-[10px] text-slate-400">{formatShortDate(d)}</div>
                  </th>
                ))}
                <th className="py-3.5 px-3 text-right font-medium">Week</th>
                <th className="py-3.5 px-3 text-right font-medium">Streak</th>
                <th className="py-3.5 px-4 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800 text-sm">
              {activeHabits.map((h) => {
                const doneThisWeek = weekDays.filter(
                  (d) => logLookup.get(`${h.id}_${d}`) === true,
                ).length;
                const streaks = computeHabitStreaks(h.id, habitLogs, todayIso);
                return (
                  <tr key={h.id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                    <td className="py-3.5 px-4">
                      <div className="font-medium text-slate-900 dark:text-slate-100">{h.name}</div>
                      <div className="text-xs text-slate-500">
                        {h.category} · {h.targetDaysPerWeek} days/wk
                      </div>
                    </td>
                    {weekDays.map((d) => {
                      const done = logLookup.get(`${h.id}_${d}`) === true;
                      return (
                        <td key={d} className="py-3.5 px-2 text-center">
                          <button
                            type="button"
                            onClick={() => handleToggleDay(h.id, d)}
                            aria-label={`Toggle ${h.name} on ${d}`}
                            className={`w-9 h-9 rounded-lg inline-flex items-center justify-center border transition-colors ${
                              done
                                ? 'bg-emerald-600 border-emerald-600 text-white'
                                : 'border-slate-200 dark:border-slate-700 hover:border-blue-500 text-transparent'
                            }`}
                          >
                            <Check className="w-4 h-4" />
                          </button>
                        </td>
                      );
                    })}
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs">
                      {doneThisWeek}/{h.targetDaysPerWeek}
                    </td>
                    <td className="py-3.5 px-3 text-right font-mono tabular-nums text-xs text-slate-600 dark:text-slate-400">
                      {streaks.current}d · Best {streaks.longest}d
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            setEditingHabitId(h.id);
                            setName(h.name);
                            setDescription(h.description || '');
                            setCategory(h.category);
                            setTargetDaysPerWeek(h.targetDaysPerWeek);
                            setShowForm(true);
                            window.scrollTo({ top: 0, behavior: 'smooth' });
                          }}
                          aria-label="Edit habit"
                          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteWithUndo(h)}
                          aria-label="Delete habit"
                          className="p-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-red-600"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* 28-Day Calendar Visualization */}
      {activeHabits.length > 0 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
          <h2 className="font-display text-lg font-semibold">Last 28 days</h2>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Darker green means you checked off more habits that day.
          </p>
          <div className="mt-4 grid grid-cols-7 sm:grid-cols-14 gap-2">
            {last28Days.map((day) => {
              const count = activeHabits.filter(
                (h) => logLookup.get(`${h.id}_${day}`) === true,
              ).length;
              const ratio = activeHabits.length > 0 ? count / activeHabits.length : 0;
              const shade =
                ratio === 0
                  ? 'bg-slate-100 dark:bg-slate-800 text-slate-500'
                  : ratio < 0.5
                    ? 'bg-emerald-200 dark:bg-emerald-900/60 text-emerald-900 dark:text-emerald-200'
                    : ratio < 1
                      ? 'bg-emerald-400 dark:bg-emerald-700 text-white'
                      : 'bg-emerald-600 dark:bg-emerald-500 text-white';

              return (
                <div
                  key={day}
                  title={`${day}: ${count}/${activeHabits.length} habits`}
                  className={`p-2 rounded-lg text-center ${shade}`}
                >
                  <div className="font-mono text-[10px]">{day.slice(8)}</div>
                  <div className="font-mono tabular-nums text-[11px] font-semibold">
                    {count}/{activeHabits.length}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}
    </div>
  );
}
