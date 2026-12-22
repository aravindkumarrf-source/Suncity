# Sunline City Firestore Security Specification

## 1. Data Invariants
1. **Owner-Only Mutations**: Only the authenticated, email-verified user whose `request.auth.uid` matches `{userId}` may create or update `/players/{userId}` or `/players/{userId}/private/account`.
2. **PII Isolation**: Email addresses are stored exclusively in `/players/{userId}/private/account` and never in `/players/{userId}` or `/sessions/{sessionId}`.
3. **Immutable Audit Fields**: `uid` and `createdAt` can never be mutated on update; `createdAt` and `updatedAt` must equal `request.time`.
4. **Bounded Economic & Score Fields**: `cash`, `score`, `respect`, `heistsCompleted`, `escapesCompleted`, `cashEarned`, `scoreEarned`, and `durationSec` are strictly bounded numbers; `unlockedVehicles` is strictly bounded to 1..5 allowlisted vehicle strings.
5. **Safe List Queries**: `/players` `list` explicitly enforces `resource.data.isPublicLeaderboard == true`. `/sessions` `list` explicitly enforces `resource.data.uid == request.auth.uid`. `/players/{userId}/private` denies all `list` operations.
6. **Immutable Run History**: `/sessions/{sessionId}` forbids all client updates and deletes after creation.

## 2. The "Dirty Dozen" Payloads (Expected: PERMISSION_DENIED)
1. **Identity Spoofing on Player Create**: `{ uid: "other-user", displayName: "Spoof", ... }` written to `/players/attackerUid`.
2. **Shadow Field Injection on Player Create**: Valid player payload plus `{ isAdmin: true }`.
3. **Shadow Field Update on Player Update**: Valid update plus `{ role: "superadmin" }`.
4. **Unverified Email Write**: Player create/update when `request.auth.token.email_verified == false`.
5. **Poisoned Path ID**: Writing to `/sessions/` with a 150-char ID or invalid characters (`$bad!id`).
6. **Negative / Overflow Cash Injection**: `{ cash: -500 }` or `{ cash: 99999999999 }`.
7. **Arbitrary Vehicle Array Poisoning**: `{ unlockedVehicles: ["tank", "ufo", 123, "a", "b", "c", "d", "e", "f"] }`.
8. **Fake Client Timestamp**: `{ createdAt: "2020-01-01T00:00:00Z" }` instead of `request.time`.
9. **Cross-User PII Read**: Authenticated User B attempting `get` on `/players/userA/private/account`.
10. **Blanket Query on Private Subcollection**: User attempting `list` on `/players/userA/private`.
11. **Cross-User Session List**: User B querying `/sessions` without matching `uid == userB`.
12. **Tampering with Immutable Run Session**: User attempting `update` or `delete` on an existing `/sessions/{sessionId}` document.
