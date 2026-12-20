# Security Specification & Payload-First TDD

## 1. Data Invariants

1. **Strict Owner Isolation**: Every document in `/users/{userId}` and all subcollections (`/weeklyReviews`, `/goals`, `/habits`, `/habitLogs`, `/aiInsights`, `/coachMessages`, `/notifications`, `/journalEntries`, `/achievements`) is strictly scoped to `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
2. **No Cross-User Leakage**: `allow get`, `allow list`, `allow create`, `allow update`, and `allow delete` enforce both path ownership (`userId == request.auth.uid`) and payload ownership (`incoming().userId == request.auth.uid` / `resource.data.userId == request.auth.uid`).
3. **Weekly Uniqueness**: `weeklyReviews` and `aiInsights` use `YYYY-MM-DD` Monday dates as document IDs (`weekId`), preventing duplicate reviews for the same user and week.
4. **Immutable Ownership & Timestamps**: `uid` / `userId` and `createdAt` cannot be modified after creation; `createdAt == request.time` on create and `updatedAt == request.time` on create/update.
5. **Bounded Payloads**: All strings and arrays have explicit `.size()` upper bounds, and all document IDs match `^[a-zA-Z0-9_\-]+$` (`<= 128` chars) to block storage exhaustion attacks.
6. **Strict Field Allowlists**: Both `create` (`keys().hasAll(...) && keys().hasOnly(...)`) and `update` (`affectedKeys().hasOnly(...)`) reject unapproved shadow/ghost fields.

## 2. The "Dirty Dozen" Adversarial Payloads

1. **Cross-Tenant Read**: User B attempts `get` on `/users/userA/weeklyReviews/2026-12-14` -> `PERMISSION_DENIED`.
2. **Cross-Tenant List**: User B attempts `list` on `/users/userA/goals` -> `PERMISSION_DENIED`.
3. **Unauthenticated Write**: Unauthenticated request attempts `create` on `/users/userA/goals/g1` -> `PERMISSION_DENIED`.
4. **Unverified Email Spoof**: User with `email_verified: false` attempts `create` on `/users/userA/weeklyReviews/2026-12-14` -> `PERMISSION_DENIED`.
5. **Identity Spoofing on Create**: User A attempts `create` on `/users/userA/goals/g1` with `userId: "userB"` -> `PERMISSION_DENIED`.
6. **Shadow/Ghost Field Injection**: User A attempts `create` on `/users/userA` with `{ uid: "userA", ..., isAdmin: true }` -> `PERMISSION_DENIED`.
7. **Shadow Field on Update**: User A attempts `update` on `/users/userA/goals/g1` adding `{ role: "admin" }` -> `PERMISSION_DENIED`.
8. **ID Poisoning**: User A attempts `create` on `/users/userA/goals/${'a'.repeat(200)}` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: User A attempts `create` on `/users/userA/habits/h1` with backdated `createdAt` (`!= request.time`) -> `PERMISSION_DENIED`.
10. **Immutable Field Mutation**: User A attempts `update` on `/users/userA/goals/g1` altering `createdAt` or `userId` -> `PERMISSION_DENIED`.
11. **Array Exhaustion**: User A attempts `create` on `/users/userA/weeklyReviews/2026-12-14` with 50 items in `achievements` (`> 20`) -> `PERMISSION_DENIED`.
12. **Type Poisoning**: User A attempts `update` on `/users/userA/goals/g1` setting `progress: "100%"` (string instead of number) or `progress: 999` (`> 100`) -> `PERMISSION_DENIED`.
