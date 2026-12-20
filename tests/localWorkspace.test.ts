import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LOCAL_USER_ID,
  carryForwardGoal,
  computeReviewStreak,
  createOrEnsureUserProfile,
  deleteAllUserData,
  exportAllUserData,
  listGoals,
  listWeeklyReviews,
  saveGoal,
  saveWeeklyReview,
  updateUserProfile,
} from '../src/lib/dataService.ts';
import { getWeekBoundsForDate } from '../src/shared/weekUtils.ts';

test('local dataService persists profile, reviews, goals, carry-forward, export, and reset', async () => {
  await deleteAllUserData(LOCAL_USER_ID);

  const profile = await createOrEnsureUserProfile({
    uid: LOCAL_USER_ID,
    email: '',
    displayName: 'Alex',
  });
  assert.equal(profile.displayName, 'Alex');

  await updateUserProfile(LOCAL_USER_ID, { email: 'alex@example.com', theme: 'dark' });
  const { weekStart, weekEnd, prevWeekStart } = getWeekBoundsForDate(new Date(), 'UTC');

  await saveWeeklyReview(LOCAL_USER_ID, {
    weekStart,
    weekEnd,
    status: 'completed',
    wentWell: 'Shipped local mode',
    achievements: ['Removed auth'],
    achievementTags: ['Launch'],
    slipped: '',
    unfinishedTasks: [],
    obstacles: [],
    distractions: [],
    improvementNotes: '',
    weeklyRating: 9,
    mood: 'focused',
    energyLevel: 8,
    biggestAchievement: 'Local storage workspace',
    biggestLesson: 'Simplicity wins',
    oneThingToImprove: 'Daily walk',
    productivityScore: 90,
  });

  const reviews = await listWeeklyReviews(LOCAL_USER_ID);
  assert.equal(reviews.length, 1);
  assert.equal(computeReviewStreak(reviews, 'UTC').currentStreak, 1);

  const goalId = await saveGoal(LOCAL_USER_ID, {
    id: '',
    weekStart: prevWeekStart,
    title: 'Finish budget',
    description: '',
    priority: 'high',
    category: 'Finance',
    deadline: '',
    measurableTarget: '',
    longTermObjective: '',
    status: 'in_progress',
    progress: 40,
    milestones: [],
  });

  const goalsBefore = await listGoals(LOCAL_USER_ID);
  const sourceGoal = goalsBefore.find((g) => g.id === goalId);
  assert.ok(sourceGoal);

  const carriedId = await carryForwardGoal(LOCAL_USER_ID, sourceGoal, weekStart);
  const goalsAfter = await listGoals(LOCAL_USER_ID);
  assert.equal(goalsAfter.length, 2);
  assert.equal(goalsAfter.find((g) => g.id === goalId)?.status, 'carried_forward');
  assert.equal(goalsAfter.find((g) => g.id === carriedId)?.carriedFromGoalId, goalId);

  const exported = await exportAllUserData(LOCAL_USER_ID);
  assert.equal(exported.profile?.email, 'alex@example.com');
  assert.equal(exported.weeklyReviews.length, 1);
  assert.equal(exported.goals.length, 2);

  await deleteAllUserData(LOCAL_USER_ID);
  assert.equal((await listWeeklyReviews(LOCAL_USER_ID)).length, 0);
  assert.equal((await listGoals(LOCAL_USER_ID)).length, 0);
});
