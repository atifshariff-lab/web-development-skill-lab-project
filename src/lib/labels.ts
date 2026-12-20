import type { GoalStatus, ReviewStatus } from '../shared/types';

export function formatGoalStatus(status: GoalStatus): string {
  switch (status) {
    case 'pending':
      return 'Not started';
    case 'in_progress':
      return 'Working on it';
    case 'completed':
      return 'Done';
    case 'carried_forward':
      return 'Moved to next week';
  }
}

export function formatReviewStatus(status?: ReviewStatus): string {
  switch (status) {
    case 'completed':
      return 'Finished';
    case 'draft':
      return 'In progress';
    case 'skipped':
      return 'Skipped';
    default:
      return 'Not started';
  }
}

export function describeScore(score: number): string {
  if (score >= 85) return 'Great week — keep it up!';
  if (score >= 65) return 'Solid progress — nice and steady.';
  if (score >= 45) return 'Steady start — small wins count.';
  return 'Tough week — next week is a fresh start.';
}

export const STARTER_HABITS: Array<{
  name: string;
  category: string;
  targetDaysPerWeek: number;
  description: string;
}> = [
  {
    name: '20-minute walk',
    category: 'Health',
    targetDaysPerWeek: 5,
    description: 'Step outside for fresh air and clear your head.',
  },
  {
    name: 'Read for 15 minutes',
    category: 'Learning',
    targetDaysPerWeek: 5,
    description: 'A few pages before lunch or bedtime.',
  },
  {
    name: 'No phone 30 min before bed',
    category: 'Sleep',
    targetDaysPerWeek: 5,
    description: 'Wind down for deeper, calmer rest.',
  },
];

export const QUICK_HABIT_IDEAS: Array<{
  name: string;
  category: string;
  targetDaysPerWeek: number;
}> = [
  { name: 'Drink 8 glasses of water', category: 'Health', targetDaysPerWeek: 7 },
  { name: '5-minute stretch', category: 'Health', targetDaysPerWeek: 5 },
  { name: 'Plan tomorrow (5 min)', category: 'Focus', targetDaysPerWeek: 5 },
  { name: 'No late-night scrolling', category: 'Sleep', targetDaysPerWeek: 5 },
];
