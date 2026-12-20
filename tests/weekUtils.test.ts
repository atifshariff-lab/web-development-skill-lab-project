import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDaysToIsoDate,
  calculateProductivityScore,
  getWeekBoundsForDate,
  isDueForReminder,
} from '../src/shared/weekUtils.ts';

test('Monday-to-Sunday review period calculation in America/Los_Angeles', () => {
  // Sunday Dec 20, 2026 19:00 PST (UTC-8 -> 2026-12-21T03:00:00Z)
  const sundayEvening = new Date('2026-12-21T03:00:00Z');
  const bounds = getWeekBoundsForDate(sundayEvening, 'America/Los_Angeles');
  assert.equal(bounds.localParts.weekdayName, 'Sunday');
  assert.equal(bounds.localParts.isoDate, '2026-12-20');
  assert.equal(bounds.weekStart, '2026-12-14');
  assert.equal(bounds.weekEnd, '2026-12-20');
  assert.equal(bounds.nextWeekStart, '2026-12-21');
});

test('DST spring-forward transition preserves exact 7-day Monday-to-Sunday bounds', () => {
  // Sunday March 8, 2026 19:00 PDT (spring forward happened at 2 AM)
  const springForwardSunday = new Date('2026-03-09T02:00:00Z'); // 19:00 PDT
  const bounds = getWeekBoundsForDate(springForwardSunday, 'America/Los_Angeles');
  assert.equal(bounds.localParts.weekdayName, 'Sunday');
  assert.equal(bounds.localParts.isoDate, '2026-03-08');
  assert.equal(bounds.weekStart, '2026-03-02');
  assert.equal(bounds.weekEnd, '2026-03-08');
  assert.equal(addDaysToIsoDate(bounds.weekStart, 6), bounds.weekEnd);
});

test('DST fall-back transition preserves exact 7-day Monday-to-Sunday bounds', () => {
  // Sunday November 1, 2026 19:00 PST (fall back happened at 2 AM)
  const fallBackSunday = new Date('2026-11-02T03:00:00Z'); // 19:00 PST
  const bounds = getWeekBoundsForDate(fallBackSunday, 'America/Los_Angeles');
  assert.equal(bounds.localParts.weekdayName, 'Sunday');
  assert.equal(bounds.localParts.isoDate, '2026-11-01');
  assert.equal(bounds.weekStart, '2026-10-26');
  assert.equal(bounds.weekEnd, '2026-11-01');
});

test('isDueForReminder respects user local day and time', () => {
  const beforeSeven = new Date('2026-12-21T02:30:00Z'); // 18:30 PST Sunday
  const afterSeven = new Date('2026-12-21T03:05:00Z'); // 19:05 PST Sunday

  assert.equal(
    isDueForReminder({
      now: beforeSeven,
      timeZone: 'America/Los_Angeles',
      reminderDay: 'Sunday',
      reminderTime: '19:00',
    }),
    false,
  );

  assert.equal(
    isDueForReminder({
      now: afterSeven,
      timeZone: 'America/Los_Angeles',
      reminderDay: 'Sunday',
      reminderTime: '19:00',
    }),
    true,
  );
});

test('calculateProductivityScore produces deterministic 0..100 score', () => {
  const perfect = calculateProductivityScore({
    weeklyRating: 10,
    completedGoals: 3,
    inProgressGoals: 0,
    totalGoals: 3,
    habitCompletions: 10,
    habitTargetTotal: 10,
  });
  assert.equal(perfect, 100);

  const partial = calculateProductivityScore({
    weeklyRating: 5,
    completedGoals: 1,
    inProgressGoals: 1,
    totalGoals: 3,
    habitCompletions: 5,
    habitTargetTotal: 10,
  });
  // 20 + 17.5 + 12.5 = 50
  assert.equal(partial, 50);
});
