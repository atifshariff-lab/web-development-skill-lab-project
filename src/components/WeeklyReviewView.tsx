import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Save,
  SkipForward,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  carryForwardGoal,
  saveAiInsight,
  saveGoal,
  saveWeeklyReview,
} from '../lib/dataService';
import { useToast } from '../lib/ToastContext';
import { describeScore, formatGoalStatus, formatReviewStatus } from '../lib/labels';
import {
  addDaysToIsoDate,
  calculateProductivityScore,
  formatWeekRange,
  getDaysInWeek,
  getWeekBoundsForDate,
} from '../shared/weekUtils';
import type {
  AiWeeklyInsight,
  Goal,
  GoalPriority,
  Habit,
  HabitLog,
  MoodOption,
  ReviewStatus,
  UserProfile,
  WeeklyAnalysisOutput,
  WeeklyReview,
} from '../shared/types';

interface WeeklyReviewViewProps {
  uid: string;
  profile: UserProfile;
  selectedWeekStart: string;
  onSelectWeek: (weekStart: string) => void;
  reviews: WeeklyReview[];
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  insights: AiWeeklyInsight[];
  onRefresh: () => Promise<void>;
}

interface NextGoalSlot {
  id?: string;
  title: string;
  description: string;
  priority: GoalPriority;
  category: string;
  deadline: string;
  measurableTarget: string;
  status: Goal['status'];
}

const WIN_IDEAS = [
  'Finished an important task on time',
  'Stayed focused without distractions',
  'Kept up with exercise or self-care',
  'Cleared out emails and small errands',
  'Made progress on a personal project',
];

const SIMPLE_FEELINGS: Array<{ value: MoodOption; label: string; helper: string }> = [
  { value: 'energized', label: 'Good', helper: 'Felt upbeat & steady' },
  { value: 'neutral', label: 'Okay', helper: 'A normal, mixed week' },
  { value: 'tired', label: 'Tough', helper: 'Draining or stressful' },
];

const ALL_MOODS: Array<{ value: MoodOption; label: string }> = [
  { value: 'energized', label: 'Good / Energized' },
  { value: 'focused', label: 'Focused' },
  { value: 'calm', label: 'Calm' },
  { value: 'neutral', label: 'Okay / Neutral' },
  { value: 'tired', label: 'Tough / Tired' },
  { value: 'stressed', label: 'Stressed' },
];

const STEPS: Array<{ step: 1 | 2 | 3; label: string; shortLabel: string }> = [
  { step: 1, label: '1. Wins', shortLabel: 'Wins' },
  { step: 2, label: '2. Roadblocks', shortLabel: 'Roadblocks' },
  { step: 3, label: '3. Next Week', shortLabel: 'Next Week' },
];

export function WeeklyReviewView({
  uid,
  profile,
  selectedWeekStart,
  onSelectWeek,
  reviews,
  goals,
  habits,
  habitLogs,
  insights,
  onRefresh,
}: WeeklyReviewViewProps) {
  const { showToast } = useToast();
  const tz = profile.timezone || 'UTC';
  const currentBounds = getWeekBoundsForDate(new Date(), tz);
  const weekEnd = addDaysToIsoDate(selectedWeekStart, 6);
  const nextWeekStart = addDaysToIsoDate(selectedWeekStart, 7);
  const nextWeekEnd = addDaysToIsoDate(nextWeekStart, 6);

  const existingReview = reviews.find((r) => r.weekStart === selectedWeekStart);
  const existingInsight = insights.find((i) => i.weekStart === selectedWeekStart);

  // Wizard UI states
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [showWinDetails, setShowWinDetails] = useState(false);
  const [showBlockerDetails, setShowBlockerDetails] = useState(false);
  const [showTakeaways, setShowTakeaways] = useState(false);
  const [expandedGoalSlot, setExpandedGoalSlot] = useState<number | null>(null);

  // Form states
  const [wentWell, setWentWell] = useState('');
  const [achievements, setAchievements] = useState<string[]>([]);
  const [newAchievement, setNewAchievement] = useState('');
  const [achievementTags, setAchievementTags] = useState<string[]>([]);
  const [newTag, setNewTag] = useState('');

  const [slipped, setSlipped] = useState('');
  const [unfinishedTasks, setUnfinishedTasks] = useState<string[]>([]);
  const [newUnfinished, setNewUnfinished] = useState('');
  const [obstacles, setObstacles] = useState<string[]>([]);
  const [newObstacle, setNewObstacle] = useState('');
  const [distractions, setDistractions] = useState<string[]>([]);
  const [newDistraction, setNewDistraction] = useState('');
  const [improvementNotes, setImprovementNotes] = useState('');

  const [weeklyRating, setWeeklyRating] = useState(7);
  const [mood, setMood] = useState<MoodOption>('energized');
  const [energyLevel, setEnergyLevel] = useState(7);
  const [biggestAchievement, setBiggestAchievement] = useState('');
  const [biggestLesson, setBiggestLesson] = useState('');
  const [oneThingToImprove, setOneThingToImprove] = useState('');
  const [status, setStatus] = useState<ReviewStatus>('draft');

  // 3 simple goal slots for NEXT week
  const [nextGoalSlots, setNextGoalSlots] = useState<NextGoalSlot[]>([
    {
      title: '',
      description: '',
      priority: 'high',
      category: 'Work',
      deadline: nextWeekEnd,
      measurableTarget: '',
      status: 'pending',
    },
    {
      title: '',
      description: '',
      priority: 'medium',
      category: 'Personal',
      deadline: nextWeekEnd,
      measurableTarget: '',
      status: 'pending',
    },
    {
      title: '',
      description: '',
      priority: 'medium',
      category: 'Health',
      deadline: nextWeekEnd,
      measurableTarget: '',
      status: 'pending',
    },
  ]);

  // Save & AI states
  const [dirty, setDirty] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle');
  const [saveMessage, setSaveMessage] = useState('');
  const [analyzing, setAnalyzing] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);
  const [listeningField, setListeningField] = useState<'wins' | 'roadblocks' | null>(null);
  const [carryingGoalId, setCarryingGoalId] = useState<string | null>(null);

  const hydratedWeekRef = useRef<string>('');
  const recognitionRef = useRef<{ stop: () => void } | null>(null);
  const savingRef = useRef(false);
  const pendingSaveRef = useRef<{
    status: ReviewStatus;
    silent: boolean;
    resolvers: Array<(ok: boolean) => void>;
  } | null>(null);
  const persistReviewRef = useRef<(targetStatus: ReviewStatus, silent?: boolean) => Promise<boolean>>(
    async () => false,
  );
  const editVersionRef = useRef(0);
  const insightSectionRef = useRef<HTMLElement | null>(null);

  // Hydrate form when selectedWeekStart changes (never clobber active unsaved edits)
  useEffect(() => {
    const switchingWeek = hydratedWeekRef.current !== selectedWeekStart;
    if (!switchingWeek && (dirty || savingRef.current)) {
      return;
    }
    hydratedWeekRef.current = selectedWeekStart;
    if (existingReview) {
      setWentWell(existingReview.wentWell || '');
      setAchievements(existingReview.achievements || []);
      setAchievementTags(existingReview.achievementTags || []);
      setSlipped(existingReview.slipped || '');
      setUnfinishedTasks(existingReview.unfinishedTasks || []);
      setObstacles(existingReview.obstacles || []);
      setDistractions(existingReview.distractions || []);
      setImprovementNotes(existingReview.improvementNotes || '');
      setWeeklyRating(existingReview.weeklyRating || 7);
      setMood(existingReview.mood || 'energized');
      setEnergyLevel(existingReview.energyLevel || 7);
      setBiggestAchievement(existingReview.biggestAchievement || '');
      setBiggestLesson(existingReview.biggestLesson || '');
      setOneThingToImprove(existingReview.oneThingToImprove || '');
      setStatus(existingReview.status || 'draft');
    } else if (switchingWeek) {
      setWentWell('');
      setAchievements([]);
      setAchievementTags([]);
      setSlipped('');
      setUnfinishedTasks([]);
      setObstacles([]);
      setDistractions([]);
      setImprovementNotes('');
      setWeeklyRating(7);
      setMood('energized');
      setEnergyLevel(7);
      setBiggestAchievement('');
      setBiggestLesson('');
      setOneThingToImprove('');
      setStatus('draft');
    }

    if (switchingWeek) {
      const nextGoals = goals
        .filter((g) => g.weekStart === nextWeekStart)
        .sort((a, b) => (a.slotIndex ?? 99) - (b.slotIndex ?? 99));

      const slots: NextGoalSlot[] = [0, 1, 2].map((idx) => {
        const found = nextGoals[idx];
        if (found) {
          return {
            id: found.id,
            title: found.title,
            description: found.description || '',
            priority: found.priority,
            category: found.category || 'Work',
            deadline: found.deadline || nextWeekEnd,
            measurableTarget: found.measurableTarget || '',
            status: found.status,
          };
        }
        return {
          title: '',
          description: '',
          priority: idx === 0 ? 'high' : 'medium',
          category: idx === 0 ? 'Work' : idx === 1 ? 'Personal' : 'Health',
          deadline: nextWeekEnd,
          measurableTarget: '',
          status: 'pending',
        };
      });
      setNextGoalSlots(slots);
      setStep(1);
      setExpandedGoalSlot(null);
      setDirty(false);
      setSaveState('idle');
      setSaveMessage('');
      setAiError(null);
    }
  }, [selectedWeekStart, existingReview?.id]);

  // Warn before closing tab if unsaved changes exist
  useEffect(() => {
    const handler = (e: BeforeUnloadEvent) => {
      if (dirty) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handler);
    return () => window.removeEventListener('beforeunload', handler);
  }, [dirty]);

  // Clean up speech recognition on unmount
  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        recognitionRef.current.stop();
      }
    };
  }, []);

  // Compute productivity score for this week
  const weekDays = getDaysInWeek(selectedWeekStart);
  const activeHabits = habits.filter((h) => !h.archived);
  const weekHabitLogs = habitLogs.filter((l) => l.completed && weekDays.includes(l.date));
  const habitTargetTotal = activeHabits.reduce((sum, h) => sum + h.targetDaysPerWeek, 0);

  const reviewedWeekGoals = goals.filter((g) => g.weekStart === selectedWeekStart);
  const unfinishedReviewedGoals = reviewedWeekGoals.filter(
    (g) => g.status === 'pending' || g.status === 'in_progress',
  );

  const productivityScore = useMemo(() => {
    const completed = reviewedWeekGoals.filter((g) => g.status === 'completed').length;
    const inProgress = reviewedWeekGoals.filter((g) => g.status === 'in_progress').length;
    return calculateProductivityScore({
      weeklyRating,
      completedGoals: completed,
      inProgressGoals: inProgress,
      totalGoals: reviewedWeekGoals.length,
      habitCompletions: weekHabitLogs.length,
      habitTargetTotal,
    });
  }, [weeklyRating, reviewedWeekGoals, weekHabitLogs.length, habitTargetTotal]);

  const persistReview = async (targetStatus: ReviewStatus, silent = false): Promise<boolean> => {
    if (savingRef.current) {
      return new Promise<boolean>((resolve) => {
        if (pendingSaveRef.current) {
          pendingSaveRef.current.status = targetStatus;
          pendingSaveRef.current.silent = pendingSaveRef.current.silent && silent;
          pendingSaveRef.current.resolvers.push(resolve);
        } else {
          pendingSaveRef.current = { status: targetStatus, silent, resolvers: [resolve] };
        }
      });
    }

    savingRef.current = true;
    const versionAtStart = editVersionRef.current;
    setSaveState('saving');
    setSaveMessage('Saving...');
    let succeeded = false;
    try {
      await saveWeeklyReview(uid, {
        weekStart: selectedWeekStart,
        weekEnd,
        status: targetStatus,
        wentWell,
        achievements,
        achievementTags,
        slipped,
        unfinishedTasks,
        obstacles,
        distractions,
        improvementNotes,
        weeklyRating,
        mood,
        energyLevel,
        biggestAchievement,
        biggestLesson,
        oneThingToImprove,
        productivityScore,
      });

      const updatedSlots = [...nextGoalSlots];
      for (let idx = 0; idx < updatedSlots.length; idx += 1) {
        const slot = updatedSlots[idx];
        if (slot.title.trim()) {
          const existingGoal = slot.id ? goals.find((g) => g.id === slot.id) : undefined;
          const savedId = await saveGoal(uid, {
            id: slot.id || `goal_${nextWeekStart}_slot_${idx}`,
            weekStart: nextWeekStart,
            slotIndex: idx,
            title: slot.title.trim(),
            description: slot.description,
            priority: slot.priority,
            category: slot.category || 'General',
            deadline: slot.deadline || nextWeekEnd,
            measurableTarget: slot.measurableTarget,
            longTermObjective: existingGoal?.longTermObjective || '',
            status: slot.status || 'pending',
            progress: existingGoal?.progress ?? (slot.status === 'completed' ? 100 : 0),
            milestones: existingGoal?.milestones ?? [],
          });
          updatedSlots[idx] = { ...slot, id: savedId };
        }
      }
      setNextGoalSlots(updatedSlots);
      setStatus(targetStatus);
      if (editVersionRef.current === versionAtStart) {
        setDirty(false);
      }
      setSaveState('saved');
      setSaveMessage('Saved automatically');
      await onRefresh();
      succeeded = true;
    } catch (err) {
      setSaveState('error');
      setSaveMessage(err instanceof Error ? err.message : 'Could not save right now.');
    } finally {
      savingRef.current = false;
      const queued = pendingSaveRef.current;
      pendingSaveRef.current = null;
      if (queued) {
        if (queued.silent && !succeeded) {
          queued.resolvers.forEach((resolve) => resolve(false));
        } else {
          void persistReviewRef.current(queued.status, queued.silent).then((ok) => {
            queued.resolvers.forEach((resolve) => resolve(ok));
          });
        }
      }
    }
    return succeeded;
  };
  persistReviewRef.current = persistReview;

  // Debounced autosave (1.5s after edits)
  useEffect(() => {
    if (!dirty) return;
    editVersionRef.current += 1;
    const timer = setTimeout(() => {
      void persistReview(status, true);
    }, 1500);
    return () => clearTimeout(timer);
  }, [
    dirty,
    wentWell,
    achievements,
    achievementTags,
    slipped,
    unfinishedTasks,
    obstacles,
    distractions,
    improvementNotes,
    weeklyRating,
    mood,
    energyLevel,
    biggestAchievement,
    biggestLesson,
    oneThingToImprove,
    nextGoalSlots,
  ]);

  const handleRunAiAnalysis = async () => {
    setAiError(null);
    setAnalyzing(true);
    try {
      const priorReviews = reviews
        .filter((r) => r.weekStart < selectedWeekStart && r.status === 'completed')
        .slice(0, 4)
        .map((r) => ({
          weekStart: r.weekStart,
          weeklyRating: r.weeklyRating,
          wentWell: r.wentWell.slice(0, 1000),
          slipped: r.slipped.slice(0, 1000),
          obstacles: (r.obstacles || []).slice(0, 10),
        }));

      const habitSummary = activeHabits.map((h) => ({
        name: h.name,
        targetDaysPerWeek: h.targetDaysPerWeek,
        completedDays: weekHabitLogs.filter((l) => l.habitId === h.id).length,
      }));

      const response = await fetch('/api/ai/analyze-review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          aiTone: profile.aiTone || 'analytical',
          currentReview: {
            weekStart: selectedWeekStart,
            weekEnd,
            wentWell,
            achievements,
            achievementTags,
            slipped,
            unfinishedTasks,
            obstacles,
            distractions,
            improvementNotes,
            weeklyRating,
            mood,
            energyLevel,
            biggestAchievement,
            biggestLesson,
            oneThingToImprove,
          },
          weekGoals: reviewedWeekGoals.map((g) => ({
            title: g.title,
            priority: g.priority,
            status: g.status,
            progress: g.progress,
            measurableTarget: g.measurableTarget || '',
          })),
          nextWeekGoals: nextGoalSlots
            .filter((s) => s.title.trim())
            .map((s) => ({
              title: s.title.trim(),
              priority: s.priority,
              measurableTarget: s.measurableTarget,
            })),
          habitSummary,
          previousReviews: priorReviews,
        }),
      });

      const data = (await response.json()) as {
        analysis?: WeeklyAnalysisOutput;
        modelUsed?: string;
        error?: string;
      };

      if (!response.ok || !data.analysis) {
        throw new Error(data.error || 'Could not create your AI summary right now.');
      }

      await saveAiInsight(uid, {
        weekStart: selectedWeekStart,
        weeklySummary: data.analysis.weekly_summary,
        achievements: data.analysis.achievements,
        improvementAreas: data.analysis.improvement_areas,
        recurringObstacles: data.analysis.recurring_obstacles,
        productivityObservations: data.analysis.productivity_observations,
        goalAnalysis: data.analysis.goal_analysis,
        habitObservations: data.analysis.habit_observations || '',
        unfinishedGoalReasons: data.analysis.unfinished_goal_reasons || '',
        recommendations: data.analysis.recommendations,
        nextWeekStrategy: data.analysis.next_week_strategy,
        motivationalMessage: data.analysis.motivational_message,
        modelUsed: data.modelUsed || 'gemini-helium',
      });

      await onRefresh();
      showToast({ message: 'Your AI summary is ready below!' });
      setTimeout(() => {
        insightSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 100);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'Unable to create your AI summary.');
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSaveForLater = async () => {
    const ok = await persistReview('draft', false);
    if (ok) {
      showToast({ message: 'Saved! You can finish anytime.' });
    }
  };

  const handleSkipWeek = async () => {
    const ok = await persistReview('skipped', false);
    if (ok) {
      showToast({ message: 'This week is marked as skipped.' });
    }
  };

  const handleCompleteAndAnalyze = async () => {
    const saved = await persistReview('completed', false);
    if (!saved) return;
    if (profile.aiEnabled) {
      showToast({ message: 'Check-in saved! Writing your AI summary...' });
      await handleRunAiAnalysis();
    } else {
      showToast({ message: 'Check-in saved! Have a great week ahead.' });
    }
  };

  const handleVoiceToggle = (field: 'wins' | 'roadblocks') => {
    if (listeningField && recognitionRef.current) {
      recognitionRef.current.stop();
      setListeningField(null);
      if (listeningField === field) return;
    }

    const SpeechRecognitionCtor =
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
      (window as unknown as Record<string, unknown>).webkitSpeechRecognition;

    if (!SpeechRecognitionCtor || typeof SpeechRecognitionCtor !== 'function') {
      showToast({
        message: 'Voice typing is not supported in this browser. Try Chrome or Edge.',
        tone: 'error',
      });
      return;
    }

    const recognition = new (SpeechRecognitionCtor as new () => {
      lang: string;
      continuous: boolean;
      interimResults: boolean;
      onresult: (event: { results: ArrayLike<{ 0: { transcript: string } }> }) => void;
      onerror: () => void;
      onend: () => void;
      start: () => void;
      stop: () => void;
    })();

    recognition.lang = 'en-US';
    recognition.continuous = true;
    recognition.interimResults = false;
    recognition.onresult = (event) => {
      const last = event.results[event.results.length - 1];
      if (last?.[0]?.transcript) {
        const spoken = last[0].transcript.trim();
        if (field === 'wins') {
          setWentWell((prev) => `${prev ? `${prev} ` : ''}${spoken}`);
        } else {
          setSlipped((prev) => `${prev ? `${prev} ` : ''}${spoken}`);
        }
        setDirty(true);
      }
    };
    recognition.onerror = () => setListeningField(null);
    recognition.onend = () => setListeningField(null);
    recognitionRef.current = recognition;
    recognition.start();
    setListeningField(field);
  };

  const handleCarryForward = async (goal: Goal) => {
    setCarryingGoalId(goal.id);
    try {
      await carryForwardGoal(uid, goal, nextWeekStart);
      await onRefresh();
      showToast({ message: `Moved "${goal.title}" to next week.` });
    } catch (err) {
      setSaveState('error');
      setSaveMessage(err instanceof Error ? err.message : 'Could not move goal.');
      showToast({ message: 'Could not move that goal. Please try again.', tone: 'error' });
    } finally {
      setCarryingGoalId(null);
    }
  };

  const addListItem = (
    val: string,
    setter: React.Dispatch<React.SetStateAction<string[]>>,
    clearInput: () => void,
  ) => {
    if (!val.trim()) return;
    setter((prev) => [...prev, val.trim()]);
    clearInput();
    setDirty(true);
  };

  const removeListItem = (idx: number, setter: React.Dispatch<React.SetStateAction<string[]>>) => {
    setter((prev) => prev.filter((_, i) => i !== idx));
    setDirty(true);
  };

  const goToStep = (next: 1 | 2 | 3) => {
    setStep(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const autosaveText =
    saveState === 'saving'
      ? 'Saving...'
      : saveState === 'error'
        ? `Could not save: ${saveMessage}`
        : dirty
          ? 'Saving soon...'
          : 'Saved automatically';

  const simpleFeelingMatches = (value: MoodOption) => {
    if (value === 'energized') return mood === 'energized' || mood === 'focused' || mood === 'calm';
    if (value === 'neutral') return mood === 'neutral';
    return mood === 'tired' || mood === 'stressed';
  };

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      {/* Header & Week Switcher */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
            Weekly Check-In
          </h1>
          <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-sm text-slate-500 dark:text-slate-400">
            <span>{formatWeekRange(selectedWeekStart, weekEnd)}</span>
            <span aria-hidden="true">·</span>
            <span>{formatReviewStatus(status)}</span>
            <span aria-hidden="true">·</span>
            <span
              className={
                saveState === 'error'
                  ? 'text-red-600 dark:text-red-400'
                  : saveState === 'saving'
                    ? 'text-blue-600 dark:text-blue-400'
                    : ''
              }
            >
              {autosaveText}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => onSelectWeek(addDaysToIsoDate(selectedWeekStart, -7))}
            aria-label="Previous week"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() => onSelectWeek(currentBounds.weekStart)}
            className="min-h-[40px] px-3 rounded-lg border border-slate-200 dark:border-slate-800 text-xs font-medium hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0"
          >
            This Week
          </button>
          <button
            type="button"
            onClick={() => onSelectWeek(addDaysToIsoDate(selectedWeekStart, 7))}
            aria-label="Next week"
            className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </section>

      {/* Guided 3-Step Progress Bar */}
      <section className="space-y-3" aria-label="Check-in steps">
        <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
          <span className="font-medium text-slate-700 dark:text-slate-300">
            Step {step} of 3
          </span>
          <span className="tabular-nums">
            Weekly score: {productivityScore}/100
          </span>
        </div>
        <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-blue-600 transition-all duration-300"
            style={{ width: `${(step / 3) * 100}%` }}
          />
        </div>
        <div className="grid grid-cols-3 gap-2">
          {STEPS.map((item) => {
            const active = step === item.step;
            const completed = step > item.step;
            return (
              <button
                key={item.step}
                type="button"
                onClick={() => goToStep(item.step)}
                className={`min-h-[44px] px-3 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap border ${
                  active
                    ? 'bg-blue-600 text-white border-blue-600'
                    : completed
                      ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300 border-emerald-200 dark:border-emerald-900'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                <span className="sm:hidden">{item.step}. {item.shortLabel}</span>
                <span className="hidden sm:inline">{item.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* STEP 1: WINS */}
      {step === 1 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
              What went well this week?
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Big or small — even one good moment counts. Write casually, or tap to speak.
            </p>
          </div>

          <button
            type="button"
            onClick={() => handleVoiceToggle('wins')}
            className={`w-full sm:w-auto min-h-[44px] inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border text-sm font-medium transition-colors ${
              listeningField === 'wins'
                ? 'border-red-500 text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40'
                : 'border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800'
            }`}
          >
            {listeningField === 'wins' ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            <span>{listeningField === 'wins' ? 'Stop listening' : 'Speak instead of typing'}</span>
          </button>

          <textarea
            rows={5}
            value={wentWell}
            onChange={(e) => {
              setWentWell(e.target.value);
              setDirty(true);
            }}
            placeholder="Example: I finished the report on Thursday, took three walks outside, and slept better this week."
            className="w-full p-4 text-base rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
          />

          <div>
            <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-2">
              Need ideas? Tap any win to add it:
            </div>
            <div className="flex flex-wrap gap-2">
              {WIN_IDEAS.map((idea) => {
                const added = achievements.includes(idea);
                return (
                  <button
                    key={idea}
                    type="button"
                    onClick={() => {
                      if (!added) {
                        setAchievements((prev) => [...prev, idea]);
                        setDirty(true);
                        showToast({ message: 'Added to your wins list.' });
                      }
                    }}
                    className={`min-h-[38px] px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                      added
                        ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 text-emerald-800 dark:text-emerald-300'
                        : 'border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    {added ? `Added: ${idea}` : `+ ${idea}`}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Collapsible Extra Details */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowWinDetails((v) => !v)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline min-h-[40px]"
            >
              {showWinDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              <span>
                {showWinDetails
                  ? 'Hide extra win details'
                  : `Add more details (optional)${achievements.length || achievementTags.length ? ` · ${achievements.length + achievementTags.length} added` : ''}`}
              </span>
            </button>

            {showWinDetails && (
              <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Extra wins ({achievements.length})
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newAchievement}
                      onChange={(e) => setNewAchievement(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addListItem(newAchievement, setAchievements, () => setNewAchievement(''));
                        }
                      }}
                      placeholder="Type a win and press Enter..."
                      className="flex-1 min-w-0 min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => addListItem(newAchievement, setAchievements, () => setNewAchievement(''))}
                      className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shrink-0"
                    >
                      Add
                    </button>
                  </div>
                  {achievements.length > 0 && (
                    <ul className="mt-2.5 divide-y divide-slate-100 dark:divide-slate-800">
                      {achievements.map((item, idx) => (
                        <li key={`${item}-${idx}`} className="flex items-center justify-between gap-2 py-2 text-sm">
                          <span className="text-slate-800 dark:text-slate-200">{item}</span>
                          <button
                            type="button"
                            onClick={() => removeListItem(idx, setAchievements)}
                            aria-label="Remove win"
                            className="p-1.5 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
                    Topics or tags ({achievementTags.length})
                  </label>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newTag}
                      onChange={(e) => setNewTag(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          addListItem(newTag, setAchievementTags, () => setNewTag(''));
                        }
                      }}
                      placeholder="Example: Work, Health, Family"
                      className="flex-1 min-w-0 min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                    />
                    <button
                      type="button"
                      onClick={() => addListItem(newTag, setAchievementTags, () => setNewTag(''))}
                      className="min-h-[40px] px-3.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shrink-0"
                    >
                      Add
                    </button>
                  </div>
                  {achievementTags.length > 0 && (
                    <ul className="mt-2.5 divide-y divide-slate-100 dark:divide-slate-800">
                      {achievementTags.map((tag, idx) => (
                        <li key={`${tag}-${idx}`} className="flex items-center justify-between gap-2 py-2 text-sm">
                          <span className="text-slate-800 dark:text-slate-200">{tag}</span>
                          <button
                            type="button"
                            onClick={() => removeListItem(idx, setAchievementTags)}
                            aria-label="Remove tag"
                            className="p-1.5 text-slate-400 hover:text-red-600"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* STEP 2: ROADBLOCKS & HOW THE WEEK FELT */}
      {step === 2 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
              How did this week feel, and what got in the way?
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              No judgment here — noticing what slowed you down helps next week go smoother.
            </p>
          </div>

          {/* 3 Simple Feeling Buttons */}
          <div>
            <div className="text-sm font-medium text-slate-800 dark:text-slate-200 mb-2">
              Overall mood
            </div>
            <div className="grid grid-cols-3 gap-3">
              {SIMPLE_FEELINGS.map((opt) => {
                const selected = simpleFeelingMatches(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setMood(opt.value);
                      setDirty(true);
                    }}
                    className={`min-h-[64px] p-3 rounded-lg border text-center transition-colors ${
                      selected
                        ? 'bg-blue-600 text-white border-blue-600'
                        : 'bg-slate-50 dark:bg-slate-950 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <div className="text-base font-semibold">{opt.label}</div>
                    <div className={`text-[11px] mt-0.5 hidden sm:block ${selected ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'}`}>
                      {opt.helper}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Simple Rating & Energy Sliders */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <div className="flex items-center justify-between text-sm font-medium mb-2">
                <span>How good was your week?</span>
                <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">
                  {weeklyRating}/10
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={weeklyRating}
                onChange={(e) => {
                  setWeeklyRating(Number(e.target.value));
                  setDirty(true);
                }}
                className="w-full accent-blue-600 h-2"
              />
              <div className="flex justify-between text-[11px] text-slate-400 mt-1">
                <span>Hard</span>
                <span>Great</span>
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-sm font-medium mb-2">
                <span>Energy level</span>
                <span className="font-mono tabular-nums text-blue-600 dark:text-blue-400">
                  {energyLevel}/10
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={10}
                value={energyLevel}
                onChange={(e) => {
                  setEnergyLevel(Number(e.target.value));
                  setDirty(true);
                }}
                className="w-full accent-blue-600 h-2"
              />
              <div className="flex justify-between text-[11px] text-slate-400 mt-1">
                <span>Low</span>
                <span>High</span>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-sm font-medium text-slate-800 dark:text-slate-200">
                What slipped or felt hard?
              </label>
              <button
                type="button"
                onClick={() => handleVoiceToggle('roadblocks')}
                className={`min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                  listeningField === 'roadblocks'
                    ? 'border-red-500 text-red-700 dark:text-red-300 bg-red-50 dark:bg-red-950/40'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                }`}
              >
                {listeningField === 'roadblocks' ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                <span>{listeningField === 'roadblocks' ? 'Stop listening' : 'Speak'}</span>
              </button>
            </div>
            <textarea
              rows={4}
              value={slipped}
              onChange={(e) => {
                setSlipped(e.target.value);
                setDirty(true);
              }}
              placeholder="Example: Meetings ran long on Wednesday, so I skipped my evening walk and put off laundry."
              className="w-full p-4 text-base rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600 leading-relaxed"
            />
          </div>

          {/* Unfinished goals from this week — one-tap move */}
          {unfinishedReviewedGoals.length > 0 && (
            <div className="pt-4 border-t border-slate-100 dark:border-slate-800 space-y-3">
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Unfinished goals from this week
                </div>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Tap once to move any goal to next week so you don&apos;t lose track of it.
                </p>
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {unfinishedReviewedGoals.map((g) => (
                  <div key={g.id} className="py-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {g.title}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatGoalStatus(g.status)} · {g.progress}% done
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={carryingGoalId === g.id}
                      onClick={() => handleCarryForward(g)}
                      className="min-h-[40px] inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold shrink-0 disabled:opacity-50 whitespace-nowrap"
                    >
                      <span>{carryingGoalId === g.id ? 'Moving...' : 'Move to next week'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Collapsible Extra Details */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowBlockerDetails((v) => !v)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline min-h-[40px]"
            >
              {showBlockerDetails ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              <span>
                {showBlockerDetails ? 'Hide extra details' : 'Add more details (optional)'}
              </span>
            </button>

            {showBlockerDetails && (
              <div className="mt-4 space-y-5">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    Pick a more specific mood
                  </label>
                  <select
                    value={mood}
                    onChange={(e) => {
                      setMood(e.target.value as MoodOption);
                      setDirty(true);
                    }}
                    className="w-full sm:w-64 min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  >
                    {ALL_MOODS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {[
                    {
                      label: 'Left unfinished',
                      value: newUnfinished,
                      setValue: setNewUnfinished,
                      items: unfinishedTasks,
                      setItems: setUnfinishedTasks,
                      placeholder: 'A task that waited...',
                    },
                    {
                      label: 'Main blockers',
                      value: newObstacle,
                      setValue: setNewObstacle,
                      items: obstacles,
                      setItems: setObstacles,
                      placeholder: 'What held you back?',
                    },
                    {
                      label: 'Distractions',
                      value: newDistraction,
                      setValue: setNewDistraction,
                      items: distractions,
                      setItems: setDistractions,
                      placeholder: 'Social media, noise...',
                    },
                  ].map((group) => (
                    <div key={group.label}>
                      <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                        {group.label}
                      </label>
                      <div className="flex gap-1.5">
                        <input
                          type="text"
                          value={group.value}
                          onChange={(e) => group.setValue(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              addListItem(group.value, group.setItems, () => group.setValue(''));
                            }
                          }}
                          placeholder={group.placeholder}
                          className="flex-1 min-w-0 min-h-[40px] px-2.5 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                        />
                        <button
                          type="button"
                          onClick={() => addListItem(group.value, group.setItems, () => group.setValue(''))}
                          aria-label={`Add to ${group.label}`}
                          className="min-h-[40px] min-w-[40px] inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800"
                        >
                          <Plus className="w-4 h-4" />
                        </button>
                      </div>
                      {group.items.length > 0 && (
                        <ul className="mt-2 space-y-1">
                          {group.items.map((t, i) => (
                            <li
                              key={`${t}-${i}`}
                              className="flex items-center justify-between gap-2 text-xs py-1.5 px-2.5 rounded bg-slate-50 dark:bg-slate-950"
                            >
                              <span className="truncate">{t}</span>
                              <button
                                type="button"
                                onClick={() => removeListItem(i, group.setItems)}
                                aria-label="Remove item"
                                className="text-slate-400 hover:text-red-600 shrink-0"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  ))}
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5">
                    What would make next week easier?
                  </label>
                  <textarea
                    rows={2}
                    value={improvementNotes}
                    onChange={(e) => {
                      setImprovementNotes(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="Example: Turn off notifications before noon."
                    className="w-full p-3 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* STEP 3: NEXT WEEK'S 3 GOALS */}
      {step === 3 && (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6">
          <div>
            <h2 className="font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
              Pick up to 3 simple goals for next week
            </h2>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              For {formatWeekRange(nextWeekStart, nextWeekEnd)}. Keep them short and doable.
            </p>
          </div>

          <div className="space-y-4">
            {nextGoalSlots.map((slot, idx) => {
              const expanded = expandedGoalSlot === idx;
              return (
                <div key={idx} className="space-y-2 pb-4 border-b border-slate-100 dark:border-slate-800 last:border-b-0 last:pb-0">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor={`next-goal-${idx}`}
                      className="text-sm font-semibold text-slate-800 dark:text-slate-200"
                    >
                      Goal {idx + 1}
                    </label>
                    <button
                      type="button"
                      onClick={() => setExpandedGoalSlot(expanded ? null : idx)}
                      className="text-xs font-medium text-blue-600 dark:text-blue-400 hover:underline min-h-[32px]"
                    >
                      {expanded ? 'Hide details' : 'More details'}
                    </button>
                  </div>

                  <input
                    id={`next-goal-${idx}`}
                    type="text"
                    value={slot.title}
                    onChange={(e) => {
                      const val = e.target.value;
                      setNextGoalSlots((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, title: val } : item)),
                      );
                      setDirty(true);
                    }}
                    placeholder={
                      idx === 0
                        ? 'Example: Finish my presentation slides'
                        : idx === 1
                          ? 'Example: Call the dentist'
                          : 'Example: Walk 20 minutes, 3 times'
                    }
                    className="w-full min-h-[48px] px-4 py-3 text-base rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-600"
                  />

                  {expanded && (
                    <div className="pt-2 space-y-3">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div>
                          <label className="block text-xs text-slate-500 mb-1">Importance</label>
                          <select
                            value={slot.priority}
                            onChange={(e) => {
                              const val = e.target.value as GoalPriority;
                              setNextGoalSlots((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, priority: val } : item)),
                              );
                              setDirty(true);
                            }}
                            className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          >
                            <option value="high">High importance</option>
                            <option value="medium">Medium importance</option>
                            <option value="low">Low importance</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-slate-500 mb-1">Status</label>
                          <select
                            value={slot.status}
                            onChange={(e) => {
                              const val = e.target.value as Goal['status'];
                              setNextGoalSlots((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, status: val } : item)),
                              );
                              setDirty(true);
                            }}
                            className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          >
                            <option value="pending">{formatGoalStatus('pending')}</option>
                            <option value="in_progress">{formatGoalStatus('in_progress')}</option>
                            <option value="completed">{formatGoalStatus('completed')}</option>
                          </select>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        <div>
                          <label className="block text-xs text-slate-500 mb-1">Area</label>
                          <input
                            type="text"
                            value={slot.category}
                            onChange={(e) => {
                              const val = e.target.value;
                              setNextGoalSlots((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, category: val } : item)),
                              );
                              setDirty(true);
                            }}
                            placeholder="Work, Health..."
                            className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-500 mb-1">How you&apos;ll know it&apos;s done</label>
                          <input
                            type="text"
                            value={slot.measurableTarget}
                            onChange={(e) => {
                              const val = e.target.value;
                              setNextGoalSlots((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, measurableTarget: val } : item)),
                              );
                              setDirty(true);
                            }}
                            placeholder="Example: 3 walks"
                            className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-500 mb-1">Due date</label>
                          <input
                            type="date"
                            value={slot.deadline}
                            onChange={(e) => {
                              const val = e.target.value;
                              setNextGoalSlots((prev) =>
                                prev.map((item, i) => (i === idx ? { ...item, deadline: val } : item)),
                              );
                              setDirty(true);
                            }}
                            className="w-full min-h-[40px] px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-xs text-slate-500 mb-1">Notes (optional)</label>
                        <textarea
                          rows={2}
                          value={slot.description}
                          onChange={(e) => {
                            const val = e.target.value;
                            setNextGoalSlots((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, description: val } : item)),
                            );
                            setDirty(true);
                          }}
                          placeholder="First small step to get started..."
                          className="w-full px-3 py-2 text-xs rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900"
                        />
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {/* Collapsible Key Takeaways */}
          <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
            <button
              type="button"
              onClick={() => setShowTakeaways((v) => !v)}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-blue-600 dark:text-blue-400 hover:underline min-h-[40px]"
            >
              {showTakeaways ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
              <span>
                {showTakeaways ? 'Hide key takeaways' : 'Add key takeaways (optional)'}
              </span>
            </button>

            {showTakeaways && (
              <div className="mt-4 grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Biggest win
                  </label>
                  <input
                    type="text"
                    value={biggestAchievement}
                    onChange={(e) => {
                      setBiggestAchievement(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="What you're proudest of"
                    className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    Biggest lesson
                  </label>
                  <input
                    type="text"
                    value={biggestLesson}
                    onChange={(e) => {
                      setBiggestLesson(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="One thing you learned"
                    className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    One small change
                  </label>
                  <input
                    type="text"
                    value={oneThingToImprove}
                    onChange={(e) => {
                      setOneThingToImprove(e.target.value);
                      setDirty(true);
                    }}
                    placeholder="What to tweak next week"
                    className="w-full min-h-[40px] px-3 py-2 text-sm rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
                  />
                </div>
              </div>
            )}
          </div>
        </section>
      )}

      {/* Wizard Navigation & Action Bar */}
      <section className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-4 sm:p-5">
        <div className="flex flex-wrap items-center gap-2">
          {step > 1 && (
            <button
              type="button"
              onClick={() => goToStep((step - 1) as 1 | 2)}
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Back</span>
            </button>
          )}
          <button
            type="button"
            onClick={handleSaveForLater}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>Save for later</span>
          </button>
          <button
            type="button"
            onClick={handleSkipWeek}
            className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2.5 rounded-lg text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <SkipForward className="w-4 h-4" />
            <span>Skip this week</span>
          </button>
        </div>

        <div className="flex items-center justify-end">
          {step < 3 ? (
            <button
              type="button"
              onClick={() => goToStep((step + 1) as 2 | 3)}
              className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap"
            >
              <span>{step === 1 ? 'Next: Roadblocks' : 'Next: Next Week'}</span>
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={analyzing}
              onClick={handleCompleteAndAnalyze}
              className="w-full sm:w-auto min-h-[48px] inline-flex items-center justify-center gap-2 px-6 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors disabled:opacity-50 whitespace-nowrap"
            >
              <Sparkles className="w-4 h-4" />
              <span>
                {analyzing
                  ? 'Writing your summary...'
                  : status === 'completed'
                    ? 'Save & Update My AI Summary'
                    : 'Save & Get My AI Summary'}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* AI Weekly Summary Output */}
      {(aiError || existingInsight || analyzing) && (
        <section
          ref={insightSectionRef}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 space-y-6"
        >
          <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
            <div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Your AI Summary · {describeScore(productivityScore)}
              </div>
              <h2 className="mt-1 font-display text-xl font-semibold">
                Takeaways for {formatWeekRange(selectedWeekStart, weekEnd)}
              </h2>
            </div>
            <button
              type="button"
              disabled={analyzing}
              onClick={handleRunAiAnalysis}
              className="min-h-[40px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-50"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${analyzing ? 'animate-spin' : ''}`} />
              <span>{analyzing ? 'Writing...' : 'Refresh summary'}</span>
            </button>
          </div>

          {analyzing && !existingInsight && (
            <div className="py-6 text-center text-sm text-slate-500 dark:text-slate-400">
              Reading your notes and preparing simple suggestions for next week...
            </div>
          )}

          {aiError && (
            <div className="p-4 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="flex items-start gap-2.5 text-sm text-red-700 dark:text-red-300">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div>
                  <div className="font-semibold">We couldn&apos;t finish the AI summary (your check-in is safely saved)</div>
                  <div className="mt-1 text-xs">{aiError}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={handleRunAiAnalysis}
                className="min-h-[40px] px-4 py-2 rounded-lg bg-red-600 text-white text-xs font-semibold shrink-0"
              >
                Try again
              </button>
            </div>
          )}

          {existingInsight && (
            <div className="space-y-6 text-sm">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  Summary of your week
                </h3>
                <p className="mt-2 text-slate-700 dark:text-slate-300 leading-relaxed">
                  {existingInsight.weeklySummary}
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>What went right</span>
                  </div>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                    {existingInsight.achievements.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <div className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                    Worth adjusting
                  </div>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                    {existingInsight.improvementAreas.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>

                <div>
                  <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Things that came up again
                  </div>
                  <ul className="mt-2 space-y-1.5 text-xs text-slate-700 dark:text-slate-300 list-disc pl-4">
                    {existingInsight.recurringObstacles.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5 pt-4 border-t border-slate-100 dark:border-slate-800">
                <div>
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    Patterns in your week
                  </h3>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {existingInsight.productivityObservations}
                  </p>
                  {existingInsight.habitObservations && (
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {existingInsight.habitObservations}
                    </p>
                  )}
                </div>

                <div>
                  <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                    How your goals went
                  </h3>
                  <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                    {existingInsight.goalAnalysis}
                  </p>
                  {existingInsight.unfinishedGoalReasons && (
                    <p className="mt-2 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
                      {existingInsight.unfinishedGoalReasons}
                    </p>
                  )}
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <h3 className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                  Simple tips to try
                </h3>
                <ol className="mt-2 space-y-2 text-sm text-slate-700 dark:text-slate-300 list-decimal pl-5">
                  {existingInsight.recommendations.map((rec, idx) => (
                    <li key={idx} className="leading-relaxed">
                      {rec}
                    </li>
                  ))}
                </ol>
              </div>

              <div className="pt-4 border-t border-slate-100 dark:border-slate-800">
                <div className="text-xs font-semibold text-blue-600 dark:text-blue-400">
                  Game plan for next week
                </div>
                <p className="mt-1.5 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
                  {existingInsight.nextWeekStrategy}
                </p>
                <p className="mt-3 text-xs italic text-slate-500 dark:text-slate-400">
                  {existingInsight.motivationalMessage}
                </p>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
}
