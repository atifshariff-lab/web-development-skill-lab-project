import React, { useRef, useState } from 'react';
import { Send } from 'lucide-react';
import { authFetch } from '../lib/firebase';
import { saveCoachMessage } from '../lib/dataService';
import { addDaysToIsoDate, getLocalDateTimeParts } from '../shared/weekUtils';
import type {
  CoachMessage,
  Goal,
  Habit,
  HabitLog,
  UserProfile,
  WeeklyReview,
} from '../shared/types';

interface AiCoachViewProps {
  uid: string;
  profile: UserProfile;
  reviews: WeeklyReview[];
  goals: Goal[];
  habits: Habit[];
  habitLogs: HabitLog[];
  messages: CoachMessage[];
  onRefresh: () => Promise<void>;
}

const STARTER_PROMPTS = [
  'What have I improved over the last month?',
  'Why do I keep missing my goals?',
  'What are my biggest productivity problems?',
  'Which habits are helping me?',
  'What should I focus on next week?',
  'Compare my current month with the previous month.',
];

export function AiCoachView({
  uid,
  profile,
  reviews,
  goals,
  habits,
  habitLogs,
  messages,
  onRefresh,
}: AiCoachViewProps) {
  const [question, setQuestion] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const tz = profile.timezone || 'UTC';
  const todayIso = getLocalDateTimeParts(new Date(), tz).isoDate;
  const thirtyDaysAgo = addDaysToIsoDate(todayIso, -30);

  const handleAsk = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;

    setError(null);
    setSending(true);
    setQuestion('');

    try {
      await saveCoachMessage(uid, 'user', trimmed);
      await onRefresh();

      const recentHabits = habits
        .filter((h) => !h.archived)
        .map((h) => ({
          name: h.name,
          category: h.category,
          targetDaysPerWeek: h.targetDaysPerWeek,
          recentCompletions: habitLogs.filter(
            (l) => l.habitId === h.id && l.completed && l.date >= thirtyDaysAgo,
          ).length,
        }));

      const res = await authFetch('/api/ai/coach', {
        method: 'POST',
        body: JSON.stringify({
          question: trimmed,
          aiTone: profile.aiTone || 'analytical',
          conversationHistory: messages.slice(-10).map((m) => ({
            role: m.role,
            content: m.content.slice(0, 4000),
          })),
          userContext: {
            reviews: reviews.slice(0, 16).map((r) => ({
              weekStart: r.weekStart,
              weekEnd: r.weekEnd,
              status: r.status,
              weeklyRating: r.weeklyRating,
              energyLevel: r.energyLevel,
              mood: r.mood,
              productivityScore: r.productivityScore,
              wentWell: (r.wentWell || '').slice(0, 1500),
              slipped: (r.slipped || '').slice(0, 1500),
              obstacles: (r.obstacles || []).slice(0, 15),
              biggestLesson: (r.biggestLesson || '').slice(0, 500),
            })),
            goals: goals.slice(0, 50).map((g) => ({
              weekStart: g.weekStart,
              title: g.title,
              priority: g.priority,
              status: g.status,
              progress: g.progress,
              category: g.category,
            })),
            habits: recentHabits,
          },
        }),
      });

      const data = (await res.json()) as { reply?: string; error?: string };
      if (!res.ok || !data.reply) {
        throw new Error(data.error || 'AI Coach failed to respond.');
      }

      await saveCoachMessage(uid, 'assistant', data.reply);
      await onRefresh();
      setTimeout(() => listEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 80);
    } catch (err) {
      setQuestion((prev) => prev || trimmed);
      setError(err instanceof Error ? err.message : 'Unable to reach AI Coach.');
    } finally {
      setSending(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 flex items-center gap-5">
        <div className="w-16 h-16 rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 shrink-0 bg-slate-100 dark:bg-slate-800">
          {!imgFailed ? (
            <img
              src="/src/assets/images/coach_atelier_portrait_1797576733653.jpg"
              alt="Personal growth coach visual"
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover"
            />
          ) : null}
        </div>
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight">AI Personal Coach</h1>
          <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
            Grounded strictly in your private history: <span className="font-mono tabular-nums">{reviews.length}</span> review(s) · <span className="font-mono tabular-nums">{goals.length}</span> goal(s) · <span className="font-mono tabular-nums">{habits.length}</span> habit(s)
          </p>
        </div>
      </section>

      {/* Suggested Prompts */}
      <section className="flex flex-wrap gap-2">
        {STARTER_PROMPTS.map((prompt) => (
          <button
            key={prompt}
            type="button"
            disabled={sending}
            onClick={() => handleAsk(prompt)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </section>

      {/* Conversation History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 min-h-[380px] max-h-[540px] overflow-y-auto space-y-4">
        {messages.length === 0 ? (
          <div className="py-16 text-center max-w-md mx-auto">
            <h2 className="font-display text-lg font-semibold">Ask a pattern question</h2>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Your coach inspects only your own saved weekly reviews, goals, and habit logs—never fabricating metrics or referencing other users.
            </p>
          </div>
        ) : (
          messages.map((msg) => (
            <div
              key={msg.id}
              className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
            >
              <div
                className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
                  msg.role === 'user'
                    ? 'bg-blue-600 text-white'
                    : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                }`}
              >
                {msg.content}
              </div>
            </div>
          ))
        )}

        {sending && (
          <div className="text-xs text-slate-500 font-mono">
            Reviewing your history and preparing response...
          </div>
        )}
        <div ref={listEndRef} />
      </section>

      {error && (
        <div className="p-3 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-xs text-red-700 dark:text-red-300">
          {error}
        </div>
      )}

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleAsk(question);
        }}
        className="flex gap-2"
      >
        <input
          type="text"
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={sending}
          placeholder="Ask about your progress, recurring bottlenecks, or next week's focus..."
          className="flex-1 px-4 py-3 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
        <button
          type="submit"
          disabled={sending || !question.trim()}
          className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50 transition-colors"
        >
          <Send className="w-4 h-4" />
          <span>Ask</span>
        </button>
      </form>
    </div>
  );
}
