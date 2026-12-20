import React, { useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Circle,
  Edit3,
  Plus,
  Trash2,
} from 'lucide-react';
import { carryForwardGoal, deleteGoal, saveGoal } from '../lib/dataService';
import { useToast } from '../lib/ToastContext';
import { formatGoalStatus } from '../lib/labels';
import {
  addDaysToIsoDate,
  formatWeekRange,
  getMondayForIsoDate,
  getWeekBoundsForDate,
} from '../shared/weekUtils';
import type { Goal, GoalMilestone, GoalPriority, GoalStatus, UserProfile } from '../shared/types';

interface GoalsViewProps {
  uid: string;
  profile: UserProfile;
  goals: Goal[];
  onRefresh: () => Promise<void>;
}

const PRIORITY_LABEL: Record<GoalPriority, string> = {
  high: 'High importance',
  medium: 'Medium',
  low: 'Low',
};

export function GoalsView({ uid, profile, goals, onRefresh }: GoalsViewProps) {
  const { showToast } = useToast();
  const tz = profile.timezone || 'UTC';
  const currentBounds = getWeekBoundsForDate(new Date(), tz);

  const [statusFilter, setStatusFilter] = useState<'all' | GoalStatus>('all');
  const [priorityFilter, setPriorityFilter] = useState<'all' | GoalPriority>('all');
  const [showForm, setShowForm] = useState(false);
  const [editingGoalId, setEditingGoalId] = useState<string | null>(null);
  const [expandedGoalId, setExpandedGoalId] = useState<string | null>(null);

  // One-line quick add
  const [quickTitle, setQuickTitle] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);

  // Full form states
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [priority, setPriority] = useState<GoalPriority>('high');
  const [category, setCategory] = useState('Work');
  const [weekStart, setWeekStart] = useState(currentBounds.weekStart);
  const [deadline, setDeadline] = useState(currentBounds.weekEnd);
  const [measurableTarget, setMeasurableTarget] = useState('');
  const [longTermObjective, setLongTermObjective] = useState('');
  const [saving, setSaving] = useState(false);

  const [newMilestoneMap, setNewMilestoneMap] = useState<Record<string, string>>({});
  const [draftProgressMap, setDraftProgressMap] = useState<Record<string, number>>({});
  const [actionError, setActionError] = useState<string | null>(null);
  const [carryGoal, setCarryGoal] = useState<Goal | null>(null);
  const [carryTitle, setCarryTitle] = useState('');
  const [carryTarget, setCarryTarget] = useState('');
  const committingProgressRef = useRef<Set<string>>(new Set());

  const filteredGoals = useMemo(() => {
    return goals.filter((g) => {
      if (statusFilter !== 'all' && g.status !== statusFilter) return false;
      if (priorityFilter !== 'all' && g.priority !== priorityFilter) return false;
      return true;
    });
  }, [goals, statusFilter, priorityFilter]);

  const resetForm = () => {
    setEditingGoalId(null);
    setTitle('');
    setDescription('');
    setPriority('high');
    setCategory('Work');
    setWeekStart(currentBounds.weekStart);
    setDeadline(currentBounds.weekEnd);
    setMeasurableTarget('');
    setLongTermObjective('');
    setShowForm(false);
  };

  const openEdit = (g: Goal) => {
    setEditingGoalId(g.id);
    setTitle(g.title);
    setDescription(g.description || '');
    setPriority(g.priority);
    setCategory(g.category || 'Work');
    setWeekStart(g.weekStart);
    setDeadline(g.deadline || addDaysToIsoDate(g.weekStart, 6));
    setMeasurableTarget(g.measurableTarget || '');
    setLongTermObjective(g.longTermObjective || '');
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!quickTitle.trim()) return;
    setQuickSaving(true);
    setActionError(null);
    try {
      const addedTitle = quickTitle.trim();
      await saveGoal(uid, {
        id: '',
        weekStart: currentBounds.weekStart,
        slotIndex: goals.filter((g) => g.weekStart === currentBounds.weekStart).length,
        title: addedTitle,
        description: '',
        priority: 'medium',
        category: 'General',
        deadline: currentBounds.weekEnd,
        measurableTarget: '',
        longTermObjective: '',
        status: 'pending',
        progress: 0,
        milestones: [],
      });
      setQuickTitle('');
      await onRefresh();
      showToast({ message: `Added goal "${addedTitle}"` });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not add goal.');
    } finally {
      setQuickSaving(false);
    }
  };

  const handleSaveGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) return;
    setSaving(true);
    setActionError(null);
    try {
      const existing = editingGoalId ? goals.find((g) => g.id === editingGoalId) : undefined;
      const normalizedWeekStart = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(weekStart)
        ? getMondayForIsoDate(weekStart)
        : currentBounds.weekStart;
      await saveGoal(uid, {
        id: editingGoalId || '',
        weekStart: normalizedWeekStart,
        slotIndex: existing?.slotIndex ?? 0,
        title: title.trim(),
        description,
        priority,
        category: category || 'General',
        deadline,
        measurableTarget,
        longTermObjective,
        status: existing?.status ?? 'pending',
        progress: existing?.progress ?? 0,
        milestones: existing?.milestones ?? [],
      });
      const wasEditing = Boolean(editingGoalId);
      resetForm();
      await onRefresh();
      showToast({ message: wasEditing ? 'Goal updated!' : 'Goal added!' });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not save goal.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleComplete = async (g: Goal) => {
    setActionError(null);
    try {
      const nextStatus: GoalStatus = g.status === 'completed' ? 'pending' : 'completed';
      await saveGoal(uid, {
        ...g,
        status: nextStatus,
        progress: nextStatus === 'completed' ? 100 : g.progress === 100 ? 50 : g.progress,
      });
      await onRefresh();
      showToast({
        message: nextStatus === 'completed' ? `Done! "${g.title}"` : `Reopened "${g.title}"`,
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update goal.');
    }
  };

  const handleDeleteWithUndo = async (g: Goal) => {
    setActionError(null);
    const snapshot = { ...g };
    try {
      await deleteGoal(uid, g.id);
      await onRefresh();
      showToast({
        message: `Removed "${snapshot.title}"`,
        actionLabel: 'Undo',
        onAction: async () => {
          try {
            await saveGoal(uid, {
              id: snapshot.id,
              weekStart: snapshot.weekStart,
              slotIndex: snapshot.slotIndex,
              title: snapshot.title,
              description: snapshot.description || '',
              priority: snapshot.priority,
              category: snapshot.category || 'General',
              deadline: snapshot.deadline || '',
              measurableTarget: snapshot.measurableTarget || '',
              longTermObjective: snapshot.longTermObjective || '',
              status: snapshot.status,
              progress: snapshot.progress,
              milestones: snapshot.milestones || [],
              carriedFromGoalId: snapshot.carriedFromGoalId,
              carriedToWeekStart: snapshot.carriedToWeekStart,
            });
            await onRefresh();
            showToast({ message: `Restored "${snapshot.title}"` });
          } catch (restoreErr) {
            setActionError(restoreErr instanceof Error ? restoreErr.message : 'Could not undo delete.');
          }
        },
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not remove goal.');
    }
  };

  const commitProgressChange = async (g: Goal, progress: number) => {
    const commitKey = `${g.id}:${progress}`;
    if (progress === g.progress || committingProgressRef.current.has(commitKey)) return;
    committingProgressRef.current.add(commitKey);
    setActionError(null);
    try {
      const status: GoalStatus =
        progress === 100 ? 'completed' : progress > 0 ? 'in_progress' : 'pending';
      await saveGoal(uid, { ...g, progress, status });
      setDraftProgressMap((prev) => {
        const next = { ...prev };
        delete next[g.id];
        return next;
      });
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update progress.');
    } finally {
      committingProgressRef.current.delete(commitKey);
    }
  };

  const handleAddMilestone = async (g: Goal) => {
    const text = (newMilestoneMap[g.id] || '').trim();
    if (!text) return;
    setActionError(null);
    try {
      const nextMilestones: GoalMilestone[] = [
        ...(g.milestones || []),
        { id: `ms_${Date.now()}`, title: text, completed: false },
      ];
      const doneCount = nextMilestones.filter((m) => m.completed).length;
      const progress = Math.round((doneCount / nextMilestones.length) * 100);
      await saveGoal(uid, {
        ...g,
        milestones: nextMilestones,
        progress,
        status: progress === 100 ? 'completed' : progress > 0 ? 'in_progress' : g.status,
      });
      setNewMilestoneMap((prev) => ({ ...prev, [g.id]: '' }));
      await onRefresh();
      showToast({ message: 'Step added!' });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not add step.');
    }
  };

  const handleToggleMilestone = async (g: Goal, msId: string) => {
    setActionError(null);
    try {
      const nextMilestones = (g.milestones || []).map((m) =>
        m.id === msId ? { ...m, completed: !m.completed } : m,
      );
      const doneCount = nextMilestones.filter((m) => m.completed).length;
      const progress = nextMilestones.length > 0 ? Math.round((doneCount / nextMilestones.length) * 100) : g.progress;
      await saveGoal(uid, {
        ...g,
        milestones: nextMilestones,
        progress,
        status: progress === 100 ? 'completed' : progress > 0 ? 'in_progress' : 'pending',
      });
      await onRefresh();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not update step.');
    }
  };

  const handleConfirmCarryForward = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!carryGoal) return;
    setActionError(null);
    try {
      const targetWeek = addDaysToIsoDate(carryGoal.weekStart, 7);
      await carryForwardGoal(uid, carryGoal, targetWeek, {
        title: carryTitle.trim() || carryGoal.title,
        measurableTarget: carryTarget,
      });
      setCarryGoal(null);
      await onRefresh();
      showToast({ message: `Moved goal to week of ${formatWeekRange(targetWeek)}.` });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Could not move goal.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight">
            Your Goals
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Type a quick goal below, or open full options if you want dates and extra details.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (showForm && !editingGoalId) {
              setShowForm(false);
            } else {
              resetForm();
              setShowForm(true);
            }
          }}
          className="min-h-[40px] inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto"
        >
          <span>{showForm && !editingGoalId ? 'Hide full options' : 'Full options'}</span>
        </button>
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
          value={quickTitle}
          onChange={(e) => setQuickTitle(e.target.value)}
          placeholder="Type a goal for this week and press Enter... (e.g., Finish tax folder)"
          className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 text-sm rounded-lg border border-transparent bg-slate-50 dark:bg-slate-950 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
        <button
          type="submit"
          disabled={quickSaving || !quickTitle.trim()}
          className="min-h-[44px] inline-flex items-center justify-center gap-1.5 px-5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-40 transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-4 h-4" />
          <span>{quickSaving ? 'Adding...' : 'Add Goal'}</span>
        </button>
      </form>

      {/* Full Create / Edit Form */}
      {showForm && (
        <form
          onSubmit={handleSaveGoal}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
        >
          <h2 className="font-display text-lg font-semibold">
            {editingGoalId ? 'Edit Goal' : 'Add Goal with Full Options'}
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">Goal name</label>
              <input
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Example: Finish my slides"
                className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Bigger goal (optional)</label>
              <input
                type="text"
                value={longTermObjective}
                onChange={(e) => setLongTermObjective(e.target.value)}
                placeholder="Example: Get ready for spring launch"
                className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Which week?</label>
              <input
                type="date"
                required
                value={weekStart}
                onChange={(e) => {
                  const val = e.target.value;
                  setWeekStart(/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(val) ? getMondayForIsoDate(val) : val);
                }}
                className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-medium mb-1">Importance</label>
                <select
                  value={priority}
                  onChange={(e) => setPriority(e.target.value as GoalPriority)}
                  className="w-full min-h-[40px] px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                >
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Area</label>
                <input
                  type="text"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  className="w-full min-h-[40px] px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
              <div>
                <label className="block text-xs font-medium mb-1">Due date</label>
                <input
                  type="date"
                  value={deadline}
                  onChange={(e) => setDeadline(e.target.value)}
                  className="w-full min-h-[40px] px-2 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                />
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium mb-1">How you&apos;ll know it&apos;s done (optional)</label>
              <input
                type="text"
                value={measurableTarget}
                onChange={(e) => setMeasurableTarget(e.target.value)}
                placeholder="Example: 3 walks this week"
                className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Notes (optional)</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="First step or helpful reminder..."
                className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-3">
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
              {saving ? 'Saving...' : editingGoalId ? 'Save Changes' : 'Save Goal'}
            </button>
          </div>
        </form>
      )}

      {/* Simple Filters */}
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 rounded-lg border border-slate-200 dark:border-slate-800 overflow-x-auto max-w-full">
          {(['all', 'pending', 'in_progress', 'completed', 'carried_forward'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`min-h-[34px] px-3 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-slate-100 shadow-xs'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100'
              }`}
            >
              {st === 'all' ? 'All' : formatGoalStatus(st)}
            </button>
          ))}
        </div>

        <select
          value={priorityFilter}
          onChange={(e) => setPriorityFilter(e.target.value as 'all' | GoalPriority)}
          className="min-h-[40px] px-3 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900"
        >
          <option value="all">All importance</option>
          <option value="high">High importance</option>
          <option value="medium">Medium</option>
          <option value="low">Low</option>
        </select>
      </div>

      {/* Move to Next Week Modal */}
      {carryGoal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4">
          <form
            onSubmit={handleConfirmCarryForward}
            className="w-full max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4"
          >
            <h3 className="font-display text-lg font-semibold">Move goal to next week</h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              We&apos;ll keep your history from {formatWeekRange(carryGoal.weekStart)} and create a fresh copy for {formatWeekRange(addDaysToIsoDate(carryGoal.weekStart, 7))}.
            </p>
            <div>
              <label className="block text-xs font-medium mb-1">Goal name</label>
              <input
                type="text"
                required
                value={carryTitle}
                onChange={(e) => setCarryTitle(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Target for next week (optional)</label>
              <input
                type="text"
                value={carryTarget}
                onChange={(e) => setCarryTarget(e.target.value)}
                className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setCarryGoal(null)}
                className="min-h-[40px] px-4 py-2 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[40px] px-4 py-2 text-xs font-semibold rounded-lg bg-blue-600 hover:bg-blue-700 text-white"
              >
                Move to next week
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Goals List */}
      {filteredGoals.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 border border-dashed border-slate-300 dark:border-slate-800 rounded-xl p-10 text-center">
          <p className="text-sm text-slate-600 dark:text-slate-400">
            No goals here yet. Use the box above to add one in two seconds.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredGoals.map((g) => {
            const isExpanded = expandedGoalId === g.id;
            const milestoneCount = (g.milestones || []).length;
            const milestoneDone = (g.milestones || []).filter((m) => m.completed).length;

            return (
              <div
                key={g.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="flex items-start gap-3 min-w-0">
                    <button
                      type="button"
                      onClick={() => handleToggleComplete(g)}
                      aria-label={g.status === 'completed' ? 'Mark not done' : 'Mark done'}
                      className="mt-0.5 shrink-0 min-h-[28px] min-w-[28px] inline-flex items-center justify-center"
                    >
                      {g.status === 'completed' ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                      ) : (
                        <Circle className="w-5 h-5 text-slate-400 hover:text-blue-600" />
                      )}
                    </button>
                    <div className="min-w-0">
                      <div
                        className={`font-display text-lg font-semibold ${
                          g.status === 'completed' ? 'line-through text-slate-400' : 'text-slate-900 dark:text-slate-100'
                        }`}
                      >
                        {g.title}
                      </div>
                      <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                        {formatWeekRange(g.weekStart)} · {formatGoalStatus(g.status)} · {PRIORITY_LABEL[g.priority]}
                        {g.carriedFromGoalId ? ' · Moved from last week' : ''}
                      </div>
                      {g.description && (
                        <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{g.description}</p>
                      )}
                      {g.measurableTarget && (
                        <p className="mt-1 text-xs font-medium text-slate-700 dark:text-slate-300">
                          Goal: {g.measurableTarget}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {g.status !== 'completed' && g.status !== 'carried_forward' && (
                      <button
                        type="button"
                        onClick={() => {
                          setCarryGoal(g);
                          setCarryTitle(g.title);
                          setCarryTarget(g.measurableTarget || '');
                        }}
                        className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 whitespace-nowrap"
                      >
                        <span>Move</span>
                        <ArrowRight className="w-3 h-3" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEdit(g)}
                      aria-label="Edit goal"
                      className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteWithUndo(g)}
                      aria-label="Delete goal"
                      className="min-h-[38px] min-w-[38px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 hover:text-red-600 hover:bg-slate-50 dark:hover:bg-slate-800"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Progress Slider */}
                <div className="flex items-center gap-3">
                  <span className="text-xs text-slate-500 w-16 shrink-0">Progress</span>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={10}
                    value={draftProgressMap[g.id] ?? g.progress}
                    onChange={(e) => {
                      const val = Number(e.target.value);
                      setDraftProgressMap((prev) => ({ ...prev, [g.id]: val }));
                    }}
                    onMouseUp={(e) => void commitProgressChange(g, Number((e.target as HTMLInputElement).value))}
                    onTouchEnd={(e) => void commitProgressChange(g, Number((e.target as HTMLInputElement).value))}
                    onKeyUp={(e) => void commitProgressChange(g, Number((e.target as HTMLInputElement).value))}
                    onBlur={(e) => void commitProgressChange(g, Number((e.target as HTMLInputElement).value))}
                    className="flex-1 accent-blue-600"
                  />
                  <span className="font-mono tabular-nums text-xs font-semibold w-10 text-right">
                    {draftProgressMap[g.id] ?? g.progress}%
                  </span>
                </div>

                {/* Collapsible Smaller Steps */}
                <div className="pt-2 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    onClick={() => setExpandedGoalId(isExpanded ? null : g.id)}
                    className="inline-flex items-center gap-1 text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline min-h-[32px]"
                  >
                    {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                    <span>
                      {milestoneCount > 0
                        ? `Small steps (${milestoneDone}/${milestoneCount} done)`
                        : 'Break into small steps'}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="mt-2.5 space-y-2">
                      {(g.milestones || []).map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => handleToggleMilestone(g, m.id)}
                          className="w-full flex items-center gap-2 text-left text-xs py-1 text-slate-700 dark:text-slate-300"
                        >
                          {m.completed ? (
                            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                          )}
                          <span className={m.completed ? 'line-through text-slate-400' : ''}>{m.title}</span>
                        </button>
                      ))}
                      <div className="flex gap-2 pt-1">
                        <input
                          type="text"
                          value={newMilestoneMap[g.id] || ''}
                          onChange={(e) => setNewMilestoneMap((prev) => ({ ...prev, [g.id]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              void handleAddMilestone(g);
                            }
                          }}
                          placeholder="Add a tiny step and press Enter..."
                          className="flex-1 min-w-0 min-h-[38px] px-3 py-1.5 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() => handleAddMilestone(g)}
                          className="min-h-[38px] px-3.5 py-1.5 text-xs font-medium rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                        >
                          Add
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
