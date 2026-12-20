import test from 'node:test';
import assert from 'node:assert/strict';
import { WeeklyAnalysisOutputSchema } from '../src/shared/types.ts';
import {
  AnalyzeReviewRequestSchema,
  CoachAskRequestSchema,
  generateWeeklyAnalysis,
} from '../src/server/ai.ts';

test('WeeklyAnalysisOutputSchema accepts valid structured AI analysis JSON', () => {
  const valid = {
    weekly_summary: 'Completed 2 of 3 weekly goals and maintained 5/7 days of exercise.',
    achievements: ['Shipped API migration', 'Maintained 4 morning focus blocks'],
    improvement_areas: ['Limit afternoon Slack checks'],
    recurring_obstacles: ['Unscheduled afternoon meetings'],
    productivity_observations: 'Morning sessions had highest completion.',
    goal_analysis: 'Two goals completed; tax prep slipped to next week.',
    habit_observations: 'Exercise hit 5 of 5 target days.',
    unfinished_goal_reasons: 'Tax prep lacked a dedicated morning time block.',
    recommendations: [
      'Block 9:00–10:30 AM Tuesday for tax prep.',
      'Mute Slack until 11:30 AM.',
      'Keep next week capped at 3 goals.',
    ],
    next_week_strategy: 'Front-load top priority tasks before noon.',
    motivational_message: 'Steady systems beat willpower—keep protecting your mornings.',
  };

  const parsed = WeeklyAnalysisOutputSchema.parse(valid);
  assert.equal(parsed.recommendations.length, 3);
});

test('WeeklyAnalysisOutputSchema rejects incomplete or malformed AI output', () => {
  assert.throws(() => {
    WeeklyAnalysisOutputSchema.parse({
      weekly_summary: 'Too short',
      achievements: [],
    });
  });
});

test('generateWeeklyAnalysis rejects empty review content before calling AI', async () => {
  const emptyPayload = AnalyzeReviewRequestSchema.parse({
    currentReview: {
      weekStart: '2026-12-14',
      weekEnd: '2026-12-20',
      wentWell: '',
      achievements: [],
      achievementTags: [],
      slipped: '',
      unfinishedTasks: [],
      obstacles: [],
      distractions: [],
      weeklyRating: 7,
      mood: 'neutral',
      energyLevel: 7,
    },
    weekGoals: [],
    nextWeekGoals: [],
    habitSummary: [],
  });

  await assert.rejects(
    () => generateWeeklyAnalysis(emptyPayload),
    /Please add reflection notes, achievements, or goals/,
  );
});

test('CoachAskRequestSchema accepts partial or nullable Firestore context records', () => {
  const parsed = CoachAskRequestSchema.parse({
    question: '  What should I focus on next week?  ',
    userContext: {
      reviews: [
        {
          weekStart: '2026-12-14',
          weekEnd: null,
          status: null,
          weeklyRating: null,
          energyLevel: undefined,
          mood: null,
          productivityScore: null,
          wentWell: 'Finished slides',
          slipped: null,
          obstacles: null,
        },
      ],
      goals: [{ title: 'Ship v1', status: null, progress: null, category: null }],
      habits: [{ name: 'Walk', category: null, targetDaysPerWeek: null, recentCompletions: null }],
    },
  });

  assert.equal(parsed.question, 'What should I focus on next week?');
  assert.equal(parsed.aiTone, 'analytical');
  assert.equal(parsed.userContext.reviews[0].weeklyRating, 7);
  assert.equal(parsed.userContext.reviews[0].mood, 'neutral');
  assert.deepEqual(parsed.userContext.reviews[0].obstacles, []);
  assert.equal(parsed.userContext.goals[0].category, 'General');
  assert.equal(parsed.userContext.habits[0].targetDaysPerWeek, 5);
});

test('CoachAskRequestSchema rejects blank questions', () => {
  assert.throws(() => {
    CoachAskRequestSchema.parse({
      question: '   ',
    });
  });
});
