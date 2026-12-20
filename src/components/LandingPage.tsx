import React, { useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  ChevronUp,
  Sun,
  Moon,
} from 'lucide-react';
import { useTheme } from '../lib/ThemeContext';
import type { AuthMode } from './AuthModal';
import heroWeeklyDesk from '../assets/images/hero_weekly_desk_1797576732246.jpg';
import reflectionRitualCard from '../assets/images/reflection_ritual_card_1797576732352.jpg';
import coachAtelierPortrait from '../assets/images/coach_atelier_portrait_1797576733653.jpg';

interface LandingPageProps {
  onOpenAuth: (mode: AuthMode) => void;
}

const THREE_QUESTIONS = [
  {
    number: '01',
    question: 'What went well this week?',
    prompt: 'Capture wins, shipped deliverables, and moments of momentum before they fade.',
    sampleAnswer:
      'Finished the API migration ahead of Friday, kept 4 morning deep-work blocks uninterrupted, and ran 3 times.',
    outcome: 'Turns quiet progress into searchable proof and feeds AI achievement extraction.',
  },
  {
    number: '02',
    question: 'What slipped this week?',
    prompt: 'Log unfinished tasks, recurring bottlenecks, and distractions without judgment.',
    sampleAnswer:
      'Postponed quarterly tax prep again because afternoon Slack notifications broke my focus window.',
    outcome: 'Surfaces repeating obstacles across weeks so you fix root causes instead of blaming willpower.',
  },
  {
    number: '03',
    question: 'What are your top three goals for next week?',
    prompt: 'Commit to exactly three high-leverage priorities with measurable targets and deadlines.',
    sampleAnswer:
      '1. Finalize Q4 budget workbook · 2. Publish product onboarding guide · 3. Complete 4 strength sessions.',
    outcome: 'Prevents overcommitted to-do lists and carries unfinished priorities forward transparently.',
  },
];

const FAQS = [
  {
    q: 'How long does a Weekly Review take?',
    a: 'Most members finish their Sunday check-in in 5 to 10 minutes. Autosave protects every keystroke, and your top three goals flow directly into the upcoming week.',
  },
  {
    q: 'How does the Sunday reminder automation work?',
    a: 'By default, the scheduler triggers every Sunday at 7:00 PM in your selected timezone. You can customize the day, hour, and delivery channels (in-app, browser notifications, or SMTP email) and follow-up reminders suppress automatically once a week is completed.',
  },
  {
    q: 'Does the AI invent insights or guess metrics?',
    a: 'No. Productivity scores, goal completion rates, and habit percentages are calculated deterministically from your saved records. The AI analysis engine only cites facts present in your reviews and explicitly separates observations from recommendations.',
  },
  {
    q: 'Can I export or delete my history anytime?',
    a: 'Yes. You can export weekly, monthly, quarterly, and annual summaries to PDF or CSV, download your full JSON archive, or permanently delete your account data from Settings.',
  },
];

export function LandingPage({ onOpenAuth }: LandingPageProps) {
  const { resolvedTheme, setTheme } = useTheme();
  const [activeQuestion, setActiveQuestion] = useState(0);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [ritualImgFailed, setRitualImgFailed] = useState(false);
  const [coachImgFailed, setCoachImgFailed] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100">
      {/* Zone-locked 3-zone Top Bar Contract */}
      <header className="sticky top-0 z-30 bg-slate-50/90 dark:bg-slate-950/90 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between gap-8">
          <a
            href="#top"
            className="font-display text-lg font-bold tracking-tight text-slate-900 dark:text-slate-100 whitespace-nowrap shrink-0"
          >
            Weekly Review
          </a>

          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600 dark:text-slate-400">
            <a href="#three-questions" className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">
              Three Questions
            </a>
            <a href="#capabilities" className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">
              Capabilities
            </a>
            <a href="#analytics-preview" className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">
              Analytics
            </a>
            <a href="#plans" className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">
              Plans
            </a>
            <a href="#faq" className="hover:text-slate-900 dark:hover:text-slate-100 hover:underline underline-offset-4 transition-colors whitespace-nowrap shrink-0">
              FAQ
            </a>
          </nav>

          <div className="shrink-0">
            <button
              type="button"
              onClick={() => onOpenAuth('register')}
              className="px-4 py-2 text-sm font-medium rounded-lg bg-blue-600 hover:bg-blue-700 text-white transition-colors whitespace-nowrap shrink-0"
            >
              Start Free Review
            </button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Split */}
        <section className="max-w-7xl mx-auto px-6 pt-14 pb-16 lg:pt-20 lg:pb-24">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between">
              <div>
                <p className="text-xs font-medium tracking-wide text-slate-500 dark:text-slate-400">
                  AI Personal Growth System · Every Sunday at 7:00 PM
                </p>
                <h1
                  className="mt-4 font-display font-bold tracking-tight text-slate-900 dark:text-slate-100 leading-[1.08]"
                  style={{ fontSize: 'clamp(2.25rem, 4vw, 3.75rem)', textWrap: 'balance' }}
                >
                  Close every week with clarity. Start Monday with three clear goals.
                </h1>
                <p className="mt-5 text-base sm:text-lg text-slate-600 dark:text-slate-400 leading-relaxed max-w-xl">
                  Weekly Review pairs a focused five-minute Sunday reflection ritual with structured goal tracking, daily habit logs, and grounded AI analysis built from your real history.
                </p>

                <div className="mt-8 flex flex-wrap items-center gap-4">
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="inline-flex items-center gap-2 px-5 py-3 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>Create Free Account</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('login')}
                    className="px-4 py-3 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-900 text-sm font-medium text-slate-800 dark:text-slate-200 transition-colors whitespace-nowrap shrink-0"
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setTheme(resolvedTheme === 'dark' ? 'light' : 'dark')}
                    aria-label={resolvedTheme === 'dark' ? 'Switch to day mode' : 'Switch to night mode'}
                    className="min-h-[46px] inline-flex items-center gap-2 px-4 py-3 rounded-lg border border-slate-200 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-900 transition-colors whitespace-nowrap shrink-0"
                  >
                    {resolvedTheme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
                    <span>{resolvedTheme === 'dark' ? 'Day Mode' : 'Night Mode'}</span>
                  </button>
                </div>
              </div>

              <div className="mt-10 pt-6 border-t border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-6">
                <div>
                  <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-slate-100">
                    5–10m
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Sunday check-in cadence
                  </div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-slate-100">
                    3 Goals
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Weekly focus cap
                  </div>
                </div>
                <div>
                  <div className="font-mono tabular-nums text-2xl font-semibold text-slate-900 dark:text-slate-100">
                    Every Sunday
                  </div>
                  <div className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                    Timed to your timezone
                  </div>
                </div>
              </div>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[300px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-slate-200 dark:bg-slate-900">
                {!heroImgFailed ? (
                  <img
                    src={heroWeeklyDesk}
                    alt="Minimalist oak study desk with weekly journal and productivity analytics laptop"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center p-10 bg-slate-100 dark:bg-slate-900 text-slate-500 text-sm">
                    Sunday Evening Weekly Review Workspace
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Three-Question Interactive Preview */}
        <section
          id="three-questions"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16 lg:py-24"
        >
          <div className="max-w-7xl mx-auto px-6">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                The Core Reflection Loop
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Three structured questions every Sunday.
              </h2>
              <p className="mt-3 text-base text-slate-600 dark:text-slate-400">
                Instead of blank-page journaling fatigue, answer three consistent prompts that connect wins, friction, and next week&apos;s execution.
              </p>
            </div>

            <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
              <div className="lg:col-span-5 space-y-3">
                {THREE_QUESTIONS.map((item, idx) => {
                  const isActive = activeQuestion === idx;
                  return (
                    <button
                      key={item.number}
                      type="button"
                      onClick={() => setActiveQuestion(idx)}
                      className={`w-full text-left p-5 rounded-xl border transition-colors ${
                        isActive
                          ? 'bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 border-slate-900 dark:border-slate-100'
                          : 'bg-slate-50 dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div className="text-xs font-mono opacity-70">Question {item.number}</div>
                      <div className="mt-1 font-display text-lg font-semibold">{item.question}</div>
                    </button>
                  );
                })}
              </div>

              <div className="lg:col-span-7 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
                <div className="text-xs font-mono text-slate-500 dark:text-slate-400">
                  Prompt {THREE_QUESTIONS[activeQuestion].number} · Autosaved Draft
                </div>
                <h3 className="mt-2 font-display text-2xl font-semibold text-slate-900 dark:text-slate-100">
                  {THREE_QUESTIONS[activeQuestion].question}
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                  {THREE_QUESTIONS[activeQuestion].prompt}
                </p>

                <div className="mt-6 p-4 rounded-lg bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                  <div className="text-xs text-slate-400 mb-2">Example member reflection</div>
                  <p className="text-sm text-slate-800 dark:text-slate-200 leading-relaxed">
                    {THREE_QUESTIONS[activeQuestion].sampleAnswer}
                  </p>
                </div>

                <div className="mt-6 pt-5 border-t border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4 flex-wrap">
                  <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md">
                    {THREE_QUESTIONS[activeQuestion].outcome}
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenAuth('register')}
                    className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold transition-colors whitespace-nowrap shrink-0"
                  >
                    Try This Sunday
                  </button>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Capabilities Bento & How It Works */}
        <section id="capabilities" className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
            <div className="max-w-2xl">
              <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                System Architecture
              </p>
              <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-slate-100">
                Built to turn reflection into measurable follow-through.
              </h2>
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-400 max-w-sm">
              Every module reads and writes directly to your isolated personal workspace.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-12 gap-6">
            <div className="md:col-span-7 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="text-xs font-mono text-slate-500">01. Distraction-Free Weekly Review</div>
                <h3 className="mt-2 font-display text-xl font-semibold">
                  Autosaving reflection editor with goal carry-forward
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Log wins, tag achievements, list obstacles, rate your energy, and assign next week&apos;s top three priorities. Unfinished goals ask whether to carry forward instead of vanishing silently.
                </p>
              </div>
              <div className="mt-6 h-56 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800">
                {!ritualImgFailed ? (
                  <img
                    src={reflectionRitualCard}
                    alt="Pen on structured weekly grid notebook beside coffee cup"
                    referrerPolicy="no-referrer"
                    onError={() => setRitualImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-slate-100 dark:bg-slate-800" />
                )}
              </div>
            </div>

            <div className="md:col-span-5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="text-xs font-mono text-slate-500">02. Grounded AI Personal Coach</div>
                <h3 className="mt-2 font-display text-xl font-semibold">
                  Pattern recognition without fabricated fluff
                </h3>
                <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Generates structured JSON insights after each review and answers coaching questions using only your saved reviews, goals, and habit logs.
                </p>
              </div>
              <div className="mt-6 h-56 rounded-lg overflow-hidden border border-slate-200 dark:border-slate-800">
                {!coachImgFailed ? (
                  <img
                    src={coachAtelierPortrait}
                    alt="Balanced matte slate and brushed steel geometric blocks"
                    referrerPolicy="no-referrer"
                    onError={() => setCoachImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full bg-slate-100 dark:bg-slate-800" />
                )}
              </div>
            </div>

            <div className="md:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <div className="text-xs font-mono text-slate-500">03. Habit Consistency</div>
              <h3 className="mt-2 font-display text-lg font-semibold">Daily tracking & streaks</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Track custom daily habits, view 7-day grids, and measure real weekly completion percentages without punitive reset anxiety.
              </p>
            </div>

            <div className="md:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <div className="text-xs font-mono text-slate-500">04. Automatic Sunday Prompts</div>
              <h3 className="mt-2 font-display text-lg font-semibold">Timezone-aware scheduler</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Schedules Sunday 7:00 PM reminders in your local timezone, suppresses alerts once completed, and retries transient delivery issues safely.
              </p>
            </div>

            <div className="md:col-span-4 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6">
              <div className="text-xs font-mono text-slate-500">05. Executive Reports</div>
              <h3 className="mt-2 font-display text-lg font-semibold">PDF & CSV growth exports</h3>
              <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
                Compile weekly, monthly, quarterly, or annual progress reports from your database records with one-click PDF and CSV downloads.
              </p>
            </div>
          </div>
        </section>

        {/* Analytics & AI Preview */}
        <section
          id="analytics-preview"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16 lg:py-24"
        >
          <div className="max-w-7xl mx-auto px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <div className="lg:col-span-5">
                <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
                  Transparent Metrics
                </p>
                <h2 className="mt-2 font-display text-3xl font-bold tracking-tight">
                  Productivity measured by real outcomes, not guesswork.
                </h2>
                <p className="mt-3 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
                  Your weekly productivity score combines your self-rating (40%), goal execution (35%), and habit consistency (25%). Every chart updates directly from your saved reviews.
                </p>
                <div className="mt-6 space-y-3 text-sm text-slate-700 dark:text-slate-300">
                  <div className="flex items-center justify-between py-2 border-b border-slate-200 dark:border-slate-800">
                    <span>Weekly Self-Rating Weight</span>
                    <span className="font-mono tabular-nums font-medium">40%</span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-slate-200 dark:border-slate-800">
                    <span>Goal Completion Weight</span>
                    <span className="font-mono tabular-nums font-medium">35%</span>
                  </div>
                  <div className="flex items-center justify-between py-2 border-b border-slate-200 dark:border-slate-800">
                    <span>Habit Consistency Weight</span>
                    <span className="font-mono tabular-nums font-medium">25%</span>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8">
                <div className="flex items-center justify-between gap-4 pb-4 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <div className="text-xs text-slate-500">Your Weekly AI Summary</div>
                    <div className="font-display text-lg font-semibold mt-0.5">
                      Clear, Practical Takeaways
                    </div>
                  </div>
                  <span className="text-xs text-slate-500">Based on your real notes</span>
                </div>

                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-5 text-sm">
                  <div>
                    <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Observations from History
                    </div>
                    <p className="mt-2 text-slate-700 dark:text-slate-300 leading-relaxed">
                      Morning deep-work goals finished at 88% when paired with your daily shutdown habit, while meetings after 3 PM correlated with unfinished admin tasks.
                    </p>
                  </div>
                  <div>
                    <div className="text-xs font-medium text-slate-500 uppercase tracking-wider">
                      Next Week Strategy
                    </div>
                    <p className="mt-2 text-slate-700 dark:text-slate-300 leading-relaxed">
                      Reserve Tuesday and Thursday mornings for your top two high-priority goals and batch administrative tasks into one 45-minute Friday block.
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Pricing-Ready Plans (No fake payments) */}
        <section id="plans" className="max-w-7xl mx-auto px-6 py-16 lg:py-24">
          <div className="max-w-2xl">
            <p className="text-xs font-medium text-blue-600 dark:text-blue-400">Plans</p>
            <h2 className="mt-2 font-display text-3xl sm:text-4xl font-bold tracking-tight">
              Start free with full personal persistence.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="text-xs font-medium text-slate-500">For solo builders & professionals</div>
                <h3 className="mt-1 font-display text-2xl font-bold">Personal Core</h3>
                <div className="mt-3 font-mono tabular-nums text-3xl font-semibold">
                  $0 <span className="text-sm font-sans font-normal text-slate-500">/ forever</span>
                </div>
                <ul className="mt-6 space-y-3 text-sm text-slate-600 dark:text-slate-400">
                  <li>Unlimited weekly reviews and historical calendar</li>
                  <li>Top 3 weekly goals with carry-forward workflow</li>
                  <li>Custom habit tracker and streak history</li>
                  <li>AI weekly analysis and personal coach</li>
                  <li>PDF and CSV progress reports</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="mt-8 w-full py-2.5 px-4 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition-colors"
              >
                Create Free Account
              </button>
            </div>

            <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 sm:p-8 flex flex-col justify-between">
              <div>
                <div className="text-xs font-medium text-slate-500">For teams & executive coaching cohorts</div>
                <h3 className="mt-1 font-display text-2xl font-bold">Executive Team Ready</h3>
                <div className="mt-3 font-mono tabular-nums text-3xl font-semibold">
                  Custom <span className="text-sm font-sans font-normal text-slate-500">/ workspace</span>
                </div>
                <ul className="mt-6 space-y-3 text-sm text-slate-600 dark:text-slate-400">
                  <li>Everything in Personal Core</li>
                  <li>Dedicated SMTP digest configuration</li>
                  <li>Configurable OpenAI-compatible or Gemini AI endpoints</li>
                  <li>Quarterly & annual executive PDF summaries</li>
                  <li>Full JSON archive portability & data deletion controls</li>
                </ul>
              </div>
              <button
                type="button"
                onClick={() => onOpenAuth('register')}
                className="mt-8 w-full py-2.5 px-4 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold transition-colors"
              >
                Get Started Now
              </button>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50 py-16 lg:py-20"
        >
          <div className="max-w-4xl mx-auto px-6">
            <h2 className="font-display text-3xl font-bold tracking-tight">
              Frequently Asked Questions
            </h2>
            <div className="mt-8 divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="py-4">
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="w-full flex items-center justify-between gap-4 text-left py-1"
                    >
                      <span className="text-base font-medium text-slate-900 dark:text-slate-100">
                        {item.q}
                      </span>
                      {isOpen ? (
                        <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" />
                      ) : (
                        <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" />
                      )}
                    </button>
                    {isOpen && (
                      <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                        {item.a}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-slate-200 dark:border-slate-800 py-8 px-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500 dark:text-slate-400">
          <div>Weekly Review — AI Personal Growth System</div>
          <div className="flex items-center gap-6">
            <a href="#three-questions" className="hover:text-slate-900 dark:hover:text-slate-200">
              Three Questions
            </a>
            <a href="#capabilities" className="hover:text-slate-900 dark:hover:text-slate-200">
              Capabilities
            </a>
            <a href="#faq" className="hover:text-slate-900 dark:hover:text-slate-200">
              FAQ
            </a>
            <button
              type="button"
              onClick={() => onOpenAuth('login')}
              className="hover:text-slate-900 dark:hover:text-slate-200"
            >
              Sign In
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}
