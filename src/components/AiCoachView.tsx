import React, { useRef, useState } from 'react';
import { RefreshCw, Send } from 'lucide-react';
import coachPortrait from '../assets/images/coach_atelier_portrait_1797576733653.jpg';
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

function renderInlineMarkdown(text: string): React.ReactNode[] {
  const parts = text.split(/(\*\*[^*]+\*\*|\*[^*\n]+\*|`[^`\n]+`)/g);
  return parts.map((part, idx) => {
    if (part.startsWith('**') && part.endsWith('**') && part.length > 4) {
      return (
        <strong key={idx} className="font-semibold text-slate-900 dark:text-slate-100">
          {part.slice(2, -2)}
        </strong>
      );
    }
    if (part.startsWith('*') && part.endsWith('*') && part.length > 2) {
      return (
        <em key={idx} className="italic">
          {part.slice(1, -1)}
        </em>
      );
    }
    if (part.startsWith('`') && part.endsWith('`') && part.length > 2) {
      return (
        <code
          key={idx}
          className="px-1 py-0.5 rounded bg-slate-200/70 dark:bg-slate-800 font-mono text-[12px]"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    return <React.Fragment key={idx}>{part}</React.Fragment>;
  });
}

function FormattedCoachMessage({ content }: { content: string }) {
  const lines = content.split(/\r?\n/);
  const blocks: React.ReactNode[] = [];
  let listType: 'ul' | 'ol' | null = null;
  let listItems: React.ReactNode[] = [];
  let keyCounter = 0;

  const flushList = () => {
    if (!listType || listItems.length === 0) return;
    if (listType === 'ul') {
      blocks.push(
        <ul key={`list-${keyCounter++}`} className="list-disc pl-5 space-y-1">
          {listItems}
        </ul>,
      );
    } else {
      blocks.push(
        <ol key={`list-${keyCounter++}`} className="list-decimal pl-5 space-y-1">
          {listItems}
        </ol>,
      );
    }
    listType = null;
    listItems = [];
  };

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) {
      flushList();
      continue;
    }

    const headingMatch = line.match(/^#{1,4}\s+(.+)$/);
    if (headingMatch) {
      flushList();
      blocks.push(
        <h4
          key={`h-${keyCounter++}`}
          className="font-semibold text-sm text-slate-900 dark:text-slate-100 pt-1"
        >
          {renderInlineMarkdown(headingMatch[1])}
        </h4>,
      );
      continue;
    }

    const bulletMatch = line.match(/^[-*•]\s+(.+)$/);
    if (bulletMatch) {
      if (listType !== 'ul') {
        flushList();
        listType = 'ul';
      }
      listItems.push(
        <li key={`li-${keyCounter++}`} className="leading-relaxed">
          {renderInlineMarkdown(bulletMatch[1])}
        </li>,
      );
      continue;
    }

    const orderedMatch = line.match(/^\d+\.\s+(.+)$/);
    if (orderedMatch) {
      if (listType !== 'ol') {
        flushList();
        listType = 'ol';
      }
      listItems.push(
        <li key={`li-${keyCounter++}`} className="leading-relaxed">
          {renderInlineMarkdown(orderedMatch[1])}
        </li>,
      );
      continue;
    }

    flushList();
    blocks.push(
      <p key={`p-${keyCounter++}`} className="leading-relaxed">
        {renderInlineMarkdown(line)}
      </p>,
    );
  }

  flushList();
  return <div className="space-y-2">{blocks}</div>;
}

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
  const [pendingTurn, setPendingTurn] = useState<{ question: string; reply?: string } | null>(null);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastFailedQuestion, setLastFailedQuestion] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);
  const listEndRef = useRef<HTMLDivElement | null>(null);

  const tz = profile.timezone || 'UTC';
  const todayIso = getLocalDateTimeParts(new Date(), tz).isoDate;
  const thirtyDaysAgo = addDaysToIsoDate(todayIso, -30);

  const handleAsk = async (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed || sending) return;

    setError(null);
    setLastFailedQuestion(null);
    setSending(true);
    setQuestion('');
    setPendingTurn({ question: trimmed });
    setTimeout(() => listEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 40);

    try {
      const recentHabits = habits
        .filter((h) => !h.archived)
        .slice(0, 30)
        .map((h) => ({
          name: h.name || 'Habit',
          category: h.category || 'Daily',
          targetDaysPerWeek: Number.isFinite(h.targetDaysPerWeek) ? h.targetDaysPerWeek : 5,
          recentCompletions: habitLogs.filter(
            (l) => l.habitId === h.id && l.completed && l.date >= thirtyDaysAgo,
          ).length,
        }));

      const res = await fetch('/api/ai/coach', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          question: trimmed.slice(0, 2000),
          aiTone: profile.aiTone || 'analytical',
          conversationHistory: messages.slice(-10).map((m) => ({
            role: m.role,
            content: (m.content || '').slice(0, 4000),
          })),
          userContext: {
            reviews: reviews.slice(0, 16).map((r) => ({
              weekStart: r.weekStart || '',
              weekEnd: r.weekEnd || '',
              status: r.status || 'draft',
              weeklyRating: Number.isFinite(r.weeklyRating) ? r.weeklyRating : 7,
              energyLevel: Number.isFinite(r.energyLevel) ? r.energyLevel : 7,
              mood: r.mood || 'neutral',
              productivityScore: Number.isFinite(r.productivityScore) ? r.productivityScore : 0,
              wentWell: (r.wentWell || '').slice(0, 1500),
              slipped: (r.slipped || '').slice(0, 1500),
              obstacles: Array.isArray(r.obstacles) ? r.obstacles.slice(0, 15) : [],
              biggestLesson: (r.biggestLesson || '').slice(0, 500),
            })),
            goals: goals.slice(0, 50).map((g) => ({
              weekStart: g.weekStart || '',
              title: (g.title || '').slice(0, 200),
              priority: g.priority || 'medium',
              status: g.status || 'pending',
              progress: Number.isFinite(g.progress) ? g.progress : 0,
              category: (g.category || 'General').slice(0, 60),
            })),
            habits: recentHabits,
          },
        }),
      });

      const rawText = await res.text();
      let data: { reply?: string; error?: string; details?: string[] } = {};
      try {
        data = rawText ? (JSON.parse(rawText) as { reply?: string; error?: string; details?: string[] }) : {};
      } catch {
        throw new Error(
          res.ok
            ? 'Received an unexpected reply from AI Coach. Please try again.'
            : 'Could not reach AI Coach right now. Please try again in a moment.',
        );
      }

      if (!res.ok || !data.reply?.trim()) {
        const detail = data.details?.[0] ? ` (${data.details[0]})` : '';
        throw new Error((data.error || 'AI Coach could not answer right now.') + detail);
      }

      const replyText = data.reply.trim();
      setPendingTurn({ question: trimmed, reply: replyText });
      setTimeout(() => listEndRef.current?.scrollIntoView({ behavior: 'smooth' }), 60);

      try {
        await saveCoachMessage(uid, 'user', trimmed);
        await saveCoachMessage(uid, 'assistant', replyText);
        await onRefresh();
        setPendingTurn(null);
      } catch {
        setError('Got your reply above, though it could not be saved to your history right now.');
      }
    } catch (err) {
      setPendingTurn(null);
      setQuestion((prev) => prev || trimmed);
      setLastFailedQuestion(trimmed);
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
              src={coachPortrait}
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
            Reads only your own history:{' '}
            <span className="font-mono tabular-nums">{reviews.length}</span> check-in(s) ·{' '}
            <span className="font-mono tabular-nums">{goals.length}</span> goal(s) ·{' '}
            <span className="font-mono tabular-nums">{habits.length}</span> habit(s)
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
            className="min-h-[38px] px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-300 transition-colors disabled:opacity-50"
          >
            {prompt}
          </button>
        ))}
      </section>

      {/* Conversation History */}
      <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 sm:p-6 min-h-[380px] max-h-[540px] overflow-y-auto space-y-4">
        {messages.length === 0 && !pendingTurn ? (
          <div className="py-16 text-center max-w-md mx-auto">
            <h2 className="font-display text-lg font-semibold">Ask a question about your progress</h2>
            <p className="mt-2 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              Your coach looks only at your saved check-ins, goals, and habits to spot real patterns and suggest simple next steps.
            </p>
          </div>
        ) : (
          <>
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed ${
                    msg.role === 'user'
                      ? 'bg-blue-600 text-white whitespace-pre-wrap'
                      : 'bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {msg.role === 'assistant' ? (
                    <FormattedCoachMessage content={msg.content} />
                  ) : (
                    msg.content
                  )}
                </div>
              </div>
            ))}

            {pendingTurn && (
              <>
                <div className="flex justify-end">
                  <div className="max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed bg-blue-600 text-white whitespace-pre-wrap">
                    {pendingTurn.question}
                  </div>
                </div>
                {pendingTurn.reply ? (
                  <div className="flex justify-start">
                    <div className="max-w-[85%] rounded-xl px-4 py-3 text-sm leading-relaxed bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200">
                      <FormattedCoachMessage content={pendingTurn.reply} />
                    </div>
                  </div>
                ) : null}
              </>
            )}
          </>
        )}

        {sending && !pendingTurn?.reply && (
          <div className="text-xs text-slate-500 dark:text-slate-400">
            Reviewing your history and preparing your reply...
          </div>
        )}
        <div ref={listEndRef} />
      </section>

      {error && (
        <div className="p-3.5 rounded-lg bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <span className="text-xs text-red-700 dark:text-red-300">{error}</span>
          {lastFailedQuestion && (
            <button
              type="button"
              disabled={sending}
              onClick={() => void handleAsk(lastFailedQuestion)}
              className="min-h-[36px] inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold shrink-0 disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Try again</span>
            </button>
          )}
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
          placeholder="Ask about your progress, habits, or what to focus on next week..."
          className="flex-1 min-w-0 min-h-[48px] px-4 py-3 text-sm rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 focus:outline-none focus:ring-2 focus:ring-blue-600"
        />
        <button
          type="submit"
          disabled={sending || !question.trim()}
          className="min-h-[48px] inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold disabled:opacity-50 transition-colors shrink-0"
        >
          <Send className="w-4 h-4" />
          <span>Ask</span>
        </button>
      </form>
    </div>
  );
}
