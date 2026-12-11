# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
- Every document under `/users/{userId}` belongs exclusively to the authenticated user whose `request.auth.uid == userId` and whose email is verified (`request.auth.token.email_verified == true`).
- `uid` is immutable and must equal both `request.auth.uid` and the `{userId}` path parameter.
- `email` must match `request.auth.token.email`.
- `createdAt` is immutable and must equal `request.time` at creation.
- `lastLoginAt` must equal `request.time` on both create and update.
- No user can list `/users` or read another user's profile PII (`email`, `displayName`, `photoURL`).

## 2. Adversarial ("Dirty Dozen") Payloads Expected to Fail (`PERMISSION_DENIED`)
1. Unauthenticated read on `/users/uid123`.
2. Unauthenticated write on `/users/uid123`.
3. Cross-user `get` on `/users/otherUid` by signed-in user `uid123`.
4. Blanket `list` query on `/users` by signed-in user `uid123`.
5. Unverified email user attempting `create` on `/users/uid123`.
6. Spoofed `uid` (`uid: "otherUid"`) on `create` under `/users/uid123`.
7. Spoofed `email` (`email: "victim@example.com"`) not matching `request.auth.token.email`.
8. Shadow field injection (`isAdmin: true` or `role: "admin"`) on `create` or `update`.
9. Client-forged `createdAt` or `lastLoginAt` timestamp not equal to `request.time`.
10. Modifying immutable `createdAt` or `uid` during `update`.
11. Oversized `displayName` (> 120 chars) or `photoURL` (> 500 chars) resource poisoning.
12. Malformed `{userId}` path containing invalid characters or exceeding 128 chars.
