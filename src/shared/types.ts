import { z } from 'zod';

export type ReminderDay =
  | 'Sunday'
  | 'Monday'
  | 'Tuesday'
  | 'Wednesday'
  | 'Thursday'
  | 'Friday'
  | 'Saturday';

export type ThemePreference = 'light' | 'dark' | 'system';
export type AiTone = 'direct' | 'encouraging' | 'analytical';
export type ReviewStatus = 'draft' | 'completed' | 'skipped';
export type MoodOption = 'energized' | 'calm' | 'focused' | 'tired' | 'stressed' | 'neutral';
export type GoalPriority = 'high' | 'medium' | 'low';
export type GoalStatus = 'pending' | 'in_progress' | 'completed' | 'carried_forward';

export interface UserProfile {
  uid: string;
  email: string;
  displayName: string;
  photoURL?: string;
  timezone: string;
  reminderDay: ReminderDay;
  reminderTime: string;
  inAppNotifications: boolean;
  emailNotifications: boolean;
  browserNotifications: boolean;
  followUpReminder: boolean;
  theme: ThemePreference;
  aiEnabled: boolean;
  aiTone: AiTone;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface WeeklyReview {
  id: string; // YYYY-MM-DD (Monday)
  userId: string;
  weekStart: string;
  weekEnd: string;
  status: ReviewStatus;
  wentWell: string;
  achievements: string[];
  achievementTags: string[];
  slipped: string;
  unfinishedTasks: string[];
  obstacles: string[];
  distractions: string[];
  improvementNotes: string;
  weeklyRating: number;
  mood: MoodOption;
  energyLevel: number;
  biggestAchievement: string;
  biggestLesson: string;
  oneThingToImprove: string;
  productivityScore: number;
  completedAt?: unknown;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface GoalMilestone {
  id: string;
  title: string;
  completed: boolean;
}

export interface Goal {
  id: string;
  userId: string;
  weekStart: string;
  slotIndex?: number;
  title: string;
  description: string;
  priority: GoalPriority;
  category: string;
  deadline: string;
  measurableTarget: string;
  longTermObjective: string;
  status: GoalStatus;
  progress: number;
  milestones: GoalMilestone[];
  carriedFromGoalId?: string;
  carriedToWeekStart?: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface Habit {
  id: string;
  userId: string;
  name: string;
  description: string;
  category: string;
  targetDaysPerWeek: number;
  archived: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface HabitLog {
  id: string; // ${habitId}_${date}
  userId: string;
  habitId: string;
  date: string; // YYYY-MM-DD
  completed: boolean;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export const WeeklyAnalysisOutputSchema = z.object({
  weekly_summary: z.string().min(10).max(3000),
  achievements: z.array(z.string().max(400)).max(15),
  improvement_areas: z.array(z.string().max(400)).max(15),
  recurring_obstacles: z.array(z.string().max(400)).max(15),
  productivity_observations: z.string().min(10).max(2000),
  goal_analysis: z.string().min(10).max(2000),
  habit_observations: z.string().max(2000).optional().default(''),
  unfinished_goal_reasons: z.string().max(2000).optional().default(''),
  recommendations: z.array(z.string().max(500)).min(1).max(10),
  next_week_strategy: z.string().min(10).max(2000),
  motivational_message: z.string().min(5).max(1000),
});

export type WeeklyAnalysisOutput = z.infer<typeof WeeklyAnalysisOutputSchema>;

export interface AiWeeklyInsight {
  id: string; // weekStart
  userId: string;
  weekStart: string;
  weeklySummary: string;
  achievements: string[];
  improvementAreas: string[];
  recurringObstacles: string[];
  productivityObservations: string;
  goalAnalysis: string;
  habitObservations: string;
  unfinishedGoalReasons: string;
  recommendations: string[];
  nextWeekStrategy: string;
  motivationalMessage: string;
  modelUsed: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface CoachMessage {
  id: string;
  userId: string;
  role: 'user' | 'assistant';
  content: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface NotificationItem {
  id: string;
  userId: string;
  weekStart: string;
  type: 'sunday_prompt' | 'follow_up' | 'system';
  title: string;
  message: string;
  channel: 'in_app' | 'email' | 'browser';
  deliveryStatus: 'pending' | 'sent' | 'failed' | 'suppressed';
  read: boolean;
  retryCount: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface JournalEntry {
  id: string;
  userId: string;
  weekStart: string;
  content: string;
  tag: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface AchievementBadge {
  id: string;
  userId: string;
  badgeKey: string;
  title: string;
  description: string;
  createdAt?: unknown;
  updatedAt?: unknown;
}
