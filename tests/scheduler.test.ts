import test from 'node:test';
import assert from 'node:assert/strict';
import {
  evaluateReminderForUser,
  registerUserSchedule,
  runScheduledCheckForUser,
} from '../src/server/scheduler.ts';

test('Sunday scheduler triggers once, suppresses duplicates, and suppresses completed reviews', async () => {
  const sunday7pmUtc = new Date('2026-12-20T19:05:00Z');
  const record = registerUserSchedule({
    uid: 'test-user-sched-1',
    email: 'member@example.com',
    displayName: 'Test Member',
    timezone: 'UTC',
    reminderDay: 'Sunday',
    reminderTime: '19:00',
    emailNotifications: false,
    inAppNotifications: true,
    browserNotifications: false,
    followUpReminder: true,
    completedWeeks: [],
  });

  // 1st run at Sunday 19:05 UTC -> triggers prompt
  const firstDeliveries = await runScheduledCheckForUser(record, sunday7pmUtc);
  assert.equal(firstDeliveries.length, 1);
  assert.equal(firstDeliveries[0].type, 'sunday_prompt');
  assert.equal(firstDeliveries[0].weekStart, '2026-12-14');

  // 2nd run in same week -> duplicate prevented
  const secondDeliveries = await runScheduledCheckForUser(record, sunday7pmUtc);
  assert.equal(secondDeliveries.length, 0);

  // Completed review suppresses reminder for a fresh user
  const completedUser = registerUserSchedule({
    uid: 'test-user-sched-2',
    email: 'done@example.com',
    displayName: 'Done Member',
    timezone: 'UTC',
    reminderDay: 'Sunday',
    reminderTime: '19:00',
    emailNotifications: true,
    inAppNotifications: true,
    browserNotifications: false,
    followUpReminder: true,
    completedWeeks: ['2026-12-14'],
  });

  const evalCompleted = evaluateReminderForUser(completedUser, sunday7pmUtc);
  assert.equal(evalCompleted.shouldCreateInAppPrompt, false);
  assert.equal(evalCompleted.shouldSendEmailPrompt, false);
  assert.equal(evalCompleted.suppressedBecauseCompleted, true);
});

test('Follow-up reminder triggers Monday morning if Sunday review was left incomplete', async () => {
  const mondayMorningUtc = new Date('2026-12-21T10:00:00Z');
  const record = registerUserSchedule({
    uid: 'test-user-followup',
    email: 'followup@example.com',
    displayName: 'Followup Member',
    timezone: 'UTC',
    reminderDay: 'Sunday',
    reminderTime: '19:00',
    emailNotifications: false,
    inAppNotifications: true,
    browserNotifications: false,
    followUpReminder: true,
    completedWeeks: [],
  });

  const evalMonday = evaluateReminderForUser(record, mondayMorningUtc);
  assert.equal(evalMonday.shouldCreateFollowUp, true);

  const deliveries = await runScheduledCheckForUser(record, mondayMorningUtc);
  assert.equal(deliveries.length, 1);
  assert.equal(deliveries[0].type, 'follow_up');
  assert.equal(deliveries[0].weekStart, '2026-12-14');
});
