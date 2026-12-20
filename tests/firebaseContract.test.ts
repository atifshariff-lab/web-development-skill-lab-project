import assert from 'node:assert/strict';
import fs from 'node:fs';
import { test } from 'node:test';
import { verifyFirebaseIdToken } from '../src/server/auth.ts';

const rulesSource = fs.readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8');
const dataServiceSource = fs.readFileSync(new URL('../src/lib/dataService.ts', import.meta.url), 'utf8');
const firebaseSource = fs.readFileSync(new URL('../src/lib/firebase.ts', import.meta.url), 'utf8');

function extractStringList(block: string, marker: string): string[] {
  const escaped = marker.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const match = block.match(new RegExp(`${escaped}\\(\\[([\\s\\S]*?)\\]\\)`));
  assert.ok(match, `Could not find ${marker}([...]) in rules block`);
  return [...match[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
}

function extractValidatorBlock(fnName: string): string {
  const start = rulesSource.indexOf(`function ${fnName}(`);
  assert.ok(start >= 0, `Validator ${fnName} not found in firestore.rules`);
  const nextFn = rulesSource.indexOf('\n    function ', start + 1);
  const nextSection = rulesSource.indexOf('\n    // 4.', start + 1);
  const endCandidates = [nextFn, nextSection].filter((n) => n > start);
  const end = endCandidates.length ? Math.min(...endCandidates) : rulesSource.length;
  return rulesSource.slice(start, end);
}

function extractMatchBlock(collectionName: string): string {
  const needle = `match /${collectionName}/`;
  const start = rulesSource.indexOf(needle);
  assert.ok(start >= 0, `Match block ${collectionName} not found in firestore.rules`);
  const nextMatch = rulesSource.indexOf('\n      match /', start + 1);
  const end = nextMatch > start ? nextMatch : rulesSource.length;
  return rulesSource.slice(start, end);
}

function validateKeys(
  payload: Record<string, unknown>,
  required: string[],
  allowed: string[],
): string | null {
  const keys = Object.keys(payload);
  for (const req of required) {
    if (!(req in payload)) return `missing required key: ${req}`;
  }
  for (const key of keys) {
    if (!allowed.includes(key)) return `unexpected shadow key: ${key}`;
  }
  return null;
}

const VALID_ID = /^[a-zA-Z0-9_-]{1,128}$/;
const VALID_DATE = /^[0-9]{4}-[0-9]{2}-[0-9]{2}$/;
const VALID_TIME = /^([01][0-9]|2[0-3]):[0-5][0-9]$/;
const TS = { __serverTimestamp: true };

test('firestore.rules regexes compile cleanly with RE2-safe syntax', () => {
  assert.doesNotMatch(rulesSource, /\\d/, 'Avoid \\d in Firestore rules; use [0-9]');
  assert.doesNotMatch(rulesSource, /\\-/, 'Avoid \\- in character classes; place - at end');
  assert.ok(VALID_ID.test('uid_abc-123'));
  assert.equal(VALID_ID.test('bad/id'), false);
  assert.equal(VALID_ID.test(''), false);
  assert.ok(VALID_DATE.test('2026-12-20'));
  assert.equal(VALID_DATE.test('2026/12/20'), false);
  assert.ok(VALID_TIME.test('19:00'));
  assert.ok(VALID_TIME.test('00:05'));
  assert.equal(VALID_TIME.test('24:00'), false);
  assert.equal(VALID_TIME.test('9:00'), false);
});

test('all 10 Firestore entity validators match expected payload contracts', () => {
  const cases: Array<{
    fnName: string;
    sample: Record<string, unknown>;
    badField: Record<string, unknown>;
  }> = [
    {
      fnName: 'isValidUserProfile',
      sample: {
        uid: 'user_123',
        email: '',
        displayName: 'Member',
        photoURL: '',
        timezone: 'UTC',
        reminderDay: 'Sunday',
        reminderTime: '19:00',
        inAppNotifications: true,
        emailNotifications: false,
        browserNotifications: false,
        followUpReminder: true,
        theme: 'light',
        aiEnabled: true,
        aiTone: 'analytical',
        createdAt: TS,
        updatedAt: TS,
      },
      badField: { role: 'admin' },
    },
    {
      fnName: 'isValidWeeklyReview',
      sample: {
        userId: 'user_123',
        weekStart: '2026-12-14',
        weekEnd: '2026-12-20',
        status: 'draft',
        wentWell: '',
        achievements: [],
        achievementTags: [],
        slipped: '',
        unfinishedTasks: [],
        obstacles: [],
        distractions: [],
        improvementNotes: '',
        weeklyRating: 7,
        mood: 'focused',
        energyLevel: 7,
        biggestAchievement: '',
        biggestLesson: '',
        oneThingToImprove: '',
        productivityScore: 70,
        completedAt: null,
        createdAt: TS,
        updatedAt: TS,
      },
      badField: { isAdmin: true },
    },
    {
      fnName: 'isValidGoal',
      sample: {
        userId: 'user_123',
        weekStart: '2026-12-14',
        slotIndex: 0,
        title: 'Ship release',
        description: '',
        priority: 'high',
        category: 'Work',
        deadline: '2026-12-20',
        measurableTarget: '',
        longTermObjective: '',
        status: 'pending',
        progress: 0,
        milestones: [],
        createdAt: TS,
        updatedAt: TS,
      },
      badField: { ownerOverride: 'other' },
    },
    {
      fnName: 'isValidHabit',
      sample: {
        userId: 'user_123',
        name: 'Morning walk',
        description: '',
        category: 'Health',
        targetDaysPerWeek: 5,
        archived: false,
        createdAt: TS,
        updatedAt: TS,
      },
      badField: { streakBonus: 99 },
    },
    {
      fnName: 'isValidHabitLog',
      sample: {
        userId: 'user_123',
        habitId: 'habit_1',
        date: '2026-12-19',
        completed: true,
        createdAt: TS,
        updatedAt: TS,
      },
      badField: { note: 'unexpected' },
    },
    {
      fnName: 'isValidAiInsight',
      sample: {
        userId: 'user_123',
        weekStart: '2026-12-14',
        weeklySummary: 'Solid week.',
        achievements: ['Shipped v1'],
        improvementAreas: ['Focus'],
        recurringObstacles: [],
        productivityObservations: 'Consistent mornings.',
        goalAnalysis: '2 of 3 completed.',
        habitObservations: '',
        unfinishedGoalReasons: '',
        recommendations: ['Protect deep work'],
        nextWeekStrategy: 'Start early.',
        motivationalMessage: 'Keep going.',
        modelUsed: 'gemini-4-hydrogen',
        createdAt: TS,
        updatedAt: TS,
      },
      badField: { promptDump: 'secret' },
    },
    {
      fnName: 'isValidCoachMessage',
      sample: {
        userId: 'user_123',
        role: 'user',
        content: 'How did my week look?',
        createdAt: TS,
        updatedAt: TS,
      },
      badField: { systemPrompt: 'override' },
    },
    {
      fnName: 'isValidNotification',
      sample: {
        userId: 'user_123',
        weekStart: '2026-12-14',
        type: 'sunday_prompt',
        title: 'Weekly Review Reminder',
        message: 'Time for your weekly review.',
        channel: 'in_app',
        deliveryStatus: 'sent',
        read: false,
        retryCount: 0,
        createdAt: TS,
        updatedAt: TS,
      },
      badField: { payload: {} },
    },
    {
      fnName: 'isValidJournalEntry',
      sample: {
        userId: 'user_123',
        weekStart: '2026-12-14',
        content: 'Learned something new.',
        tag: 'Reflection',
        createdAt: TS,
        updatedAt: TS,
      },
      badField: { privateFlag: true },
    },
    {
      fnName: 'isValidAchievement',
      sample: {
        userId: 'user_123',
        badgeKey: 'first_review',
        title: 'First Sunday Reflection',
        description: 'Completed your first structured weekly review.',
        createdAt: TS,
        updatedAt: TS,
      },
      badField: { points: 500 },
    },
  ];

  for (const c of cases) {
    const block = extractValidatorBlock(c.fnName);
    const required = extractStringList(block, 'data.keys().hasAll');
    const allowed = extractStringList(block, 'data.keys().hasOnly');
    assert.equal(validateKeys(c.sample, required, allowed), null, `${c.fnName} sample rejected`);
    assert.notEqual(
      validateKeys({ ...c.sample, ...c.badField }, required, allowed),
      null,
      `${c.fnName} failed to reject shadow field`,
    );
    const missingCopy = { ...c.sample };
    delete missingCopy[required[0]];
    assert.notEqual(
      validateKeys(missingCopy, required, allowed),
      null,
      `${c.fnName} failed to reject missing required field ${required[0]}`,
    );
  }
});

test('immutable subcollections forbid updates and mutable ones restrict affectedKeys', () => {
  for (const immutableCol of ['coachMessages', 'achievements']) {
    const block = extractMatchBlock(immutableCol);
    assert.match(block, /allow update: if false;/, `${immutableCol} must deny updates`);
  }

  const updateKeyChecks: Array<{ col: string; mustInclude: string[]; mustExclude: string[] }> = [
    {
      col: 'weeklyReviews',
      mustInclude: ['status', 'completedAt', 'productivityScore', 'updatedAt'],
      mustExclude: ['userId', 'weekStart', 'createdAt'],
    },
    {
      col: 'goals',
      mustInclude: ['status', 'progress', 'milestones', 'carriedToWeekStart', 'updatedAt'],
      mustExclude: ['userId', 'carriedFromGoalId', 'createdAt'],
    },
    {
      col: 'habits',
      mustInclude: ['name', 'targetDaysPerWeek', 'archived', 'updatedAt'],
      mustExclude: ['userId', 'createdAt'],
    },
    {
      col: 'habitLogs',
      mustInclude: ['completed', 'updatedAt'],
      mustExclude: ['userId', 'habitId', 'date', 'createdAt'],
    },
    {
      col: 'aiInsights',
      mustInclude: ['weeklySummary', 'modelUsed', 'updatedAt'],
      mustExclude: ['userId', 'weekStart', 'createdAt'],
    },
    {
      col: 'notifications',
      mustInclude: ['read', 'deliveryStatus', 'retryCount', 'updatedAt'],
      mustExclude: ['userId', 'weekStart', 'createdAt'],
    },
    {
      col: 'journalEntries',
      mustInclude: ['content', 'tag', 'updatedAt'],
      mustExclude: ['userId', 'weekStart', 'createdAt'],
    },
  ];

  for (const check of updateKeyChecks) {
    const block = extractMatchBlock(check.col);
    const allowedUpdate = extractStringList(block, 'affectedKeys().hasOnly');
    for (const k of check.mustInclude) {
      assert.ok(allowedUpdate.includes(k), `${check.col} update should allow ${k}`);
    }
    for (const k of check.mustExclude) {
      assert.equal(allowedUpdate.includes(k), false, `${check.col} update must not allow ${k}`);
    }
  }
});

test('firebase.ts initializes auth before Firestore with configured databaseId', () => {
  const authIdx = firebaseSource.indexOf('export const auth = getAuth(app);');
  const dbIdx = firebaseSource.indexOf('export const db = getFirestore(app, firebaseConfig.firestoreDatabaseId);');
  assert.ok(authIdx >= 0, 'auth must be initialized via getAuth(app)');
  assert.ok(dbIdx > authIdx, 'db must be initialized after auth with firebaseConfig.firestoreDatabaseId');
});

test('dataService.ts enforces auth readiness, userId query scoping, and missing-index fallback', () => {
  assert.match(dataServiceSource, /await auth\.authStateReady\(\);/);
  assert.match(dataServiceSource, /where\('userId', '==', uid\)/);
  assert.match(dataServiceSource, /listWithOrderFallback/);
  assert.match(dataServiceSource, /isMissingIndexError/);
  assert.match(dataServiceSource, /handleFirestoreError\(/);
  assert.match(dataServiceSource, /email_verified|isIsoDate/);
  // Required minLen=1 fields in saveAiInsight must have non-empty fallbacks
  for (const field of [
    'Summary unavailable for this week.',
    'No productivity observations recorded.',
    'No goal analysis recorded.',
    'Focus on your top three priorities next week.',
    'Keep building momentum one week at a time.',
  ]) {
    assert.ok(dataServiceSource.includes(field), `Missing non-empty fallback: ${field}`);
  }
});

test('verifyFirebaseIdToken rejects malformed tokens and non-RS256 headers', async () => {
  await assert.rejects(() => verifyFirebaseIdToken('not-a-jwt'), /Malformed JWT/);

  const hsHeader = Buffer.from(JSON.stringify({ alg: 'HS256', kid: 'k1' })).toString('base64url');
  const payload = Buffer.from(JSON.stringify({ sub: 'u1', email_verified: true })).toString('base64url');
  await assert.rejects(
    () => verifyFirebaseIdToken(`${hsHeader}.${payload}.sig`),
    /Invalid JWT algorithm or key ID/,
  );

  const noKidHeader = Buffer.from(JSON.stringify({ alg: 'RS256' })).toString('base64url');
  await assert.rejects(
    () => verifyFirebaseIdToken(`${noKidHeader}.${payload}.sig`),
    /Invalid JWT algorithm or key ID/,
  );
});

test('regression guards: notification dedupe, review hydration, and Monday normalization', async () => {
  const { getMondayForIsoDate } = await import('../src/shared/weekUtils.ts');
  assert.equal(getMondayForIsoDate('2026-12-20'), '2026-12-14'); // Sunday -> Monday
  assert.equal(getMondayForIsoDate('2026-12-16'), '2026-12-14'); // Wednesday -> Monday
  assert.equal(getMondayForIsoDate('2026-12-14'), '2026-12-14'); // Monday -> Monday

  assert.match(dataServiceSource, /createNotificationIfMissing[\s\S]*?:\s*Promise<boolean>/);

  const appSource = fs.readFileSync(new URL('../src/App.tsx', import.meta.url), 'utf8');
  assert.match(appSource, /const created = await createNotificationIfMissing\(/);
  assert.match(appSource, /created\s*&&\s*profile\.browserNotifications/);
  assert.match(appSource, /lastAutomationKeyRef/);
  assert.match(appSource, /syncedWeekUidRef/);

  const reviewSource = fs.readFileSync(new URL('../src/components/WeeklyReviewView.tsx', import.meta.url), 'utf8');
  assert.doesNotMatch(reviewSource, /\[selectedWeekStart, existingReview\?\.id, goals\.length\]/);
  assert.match(reviewSource, /if \(!switchingWeek && \(dirty \|\| savingRef\.current\)\)/);
});
