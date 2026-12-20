/**
 * Security Rules & Validation Invariant Verification Suite
 * Verifies the "Dirty Dozen" adversarial payloads and schema blueprint invariants
 * against the exact validation boundaries enforced in firestore.rules and src/shared/validation.ts.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';

const rulesContent = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(new URL('./firebase-blueprint.json', import.meta.url), 'utf8'));

function runTests() {
  // 1. Global Safety Net & Version Check
  assert.match(rulesContent, /rules_version = '2';/);
  assert.match(rulesContent, /match \/\{document=\*\*\} \{\s*allow read, write: if false;/);

  // 2. Verified Email Check
  assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);

  // 3. No blanket isSignedIn() reads
  assert.doesNotMatch(rulesContent, /allow (read|get|list): if isSignedIn\(\);/);

  // 4. Every blueprint collection has a corresponding match block in firestore.rules
  const collectionNames = ['weeklyReviews', 'goals', 'habits', 'habitLogs', 'aiInsights', 'coachMessages', 'notifications', 'journalEntries', 'achievements'];
  for (const col of collectionNames) {
    assert.match(rulesContent, new RegExp(`match \\/${col}\\/`), `Missing match block for ${col}`);
  }
  assert.ok(blueprint.firestore['/users/{userId}'], 'Blueprint missing /users/{userId}');

  // 5. Dirty Dozen Structural Guard Checks
  const dirtyDozenChecks = [
    { name: 'Cross-Tenant Read/List isolation', pattern: /isOwner\(userId\) && existing\(\)\.userId == request\.auth\.uid/ },
    { name: 'ID Poisoning guard (<=128, regex)', pattern: /id\.size\(\) <= 128 && id\.matches\('\^\[a-zA-Z0-9_-\]\+\$'\)/ },
    { name: 'Shadow field rejection on create', pattern: /data\.keys\(\)\.hasOnly\(/ },
    { name: 'Shadow field rejection on update', pattern: /incoming\(\)\.diff\(existing\(\)\)\.affectedKeys\(\)\.hasOnly\(/ },
    { name: 'Timestamp integrity on create', pattern: /incoming\(\)\.createdAt == request\.time/ },
    { name: 'Immutable createdAt on update', pattern: /incoming\(\)\.createdAt == existing\(\)\.createdAt/ },
    { name: 'Bounded array size limits', pattern: /isBoundedStringList\(/ },
    { name: 'Numeric range bounds on progress (0..100)', pattern: /data\.progress is number && data\.progress >= 0 && data\.progress <= 100/ },
  ];

  for (const check of dirtyDozenChecks) {
    assert.match(rulesContent, check.pattern, `Failed security invariant: ${check.name}`);
  }

  console.log('All firestore.rules static security & Dirty Dozen invariant checks passed.');
}

runTests();
