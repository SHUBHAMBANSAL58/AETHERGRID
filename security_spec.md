# AETHERGRID Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Strict Ownership**: Every user document (`/users/{userId}`) and all nested subcollections (`saved_locations`, `saved_comparisons`, `alert_rules`, `notifications`, `copilot_threads`, `messages`, `ml_experiments`, `generated_reports`) may only be read or mutated by the verified authenticated owner (`request.auth.uid == userId && request.auth.token.email_verified == true`) or a verified admin.
2. **PII Isolation**: User email addresses exist only in `/users/{userId}` and `/admins/{userId}` with zero public or cross-user read access.
3. **Master Gate Parent Existence**: Messages under `/users/{userId}/copilot_threads/{threadId}/messages/{messageId}` require the parent `threadId` document to exist in Firestore (`exists(...)`) and match `threadId` in the payload.
4. **Immutable Ownership & Timestamps**: `userId`/`uid` and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
5. **Bounded Types & Strict Keys**: Every write validates exact allowed keys (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), numeric coordinate bounds (`-90 <= lat <= 90`, `-180 <= lon <= 180`), string length caps, and bounded array lengths (`<= 10`).
6. **Privilege Escalation Prevention**: Users cannot write to `/admins/{userId}` from client SDKs.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User PII Read**: Non-owner `uid_b` executes `get(/users/uid_a)` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: User with `email_verified: false` writes `/users/uid_a` -> `PERMISSION_DENIED`.
3. **Owner ID Spoofing**: User `uid_a` creates `/users/uid_a/saved_locations/loc1` with `userId: "uid_b"` -> `PERMISSION_DENIED`.
4. **Shadow Field Injection**: User `uid_a` creates `/users/uid_a` with `{ ..., isAdmin: true }` -> `PERMISSION_DENIED`.
5. **ID Poisoning**: User `uid_a` creates `/users/uid_a/saved_locations/<2000-char-id>` -> `PERMISSION_DENIED`.
6. **Out-of-Bounds Coordinate**: User `uid_a` creates `saved_locations` with `lat: 145.0` -> `PERMISSION_DENIED`.
7. **Orphaned Copilot Message**: User `uid_a` creates a message under a non-existent `threadId` -> `PERMISSION_DENIED`.
8. **Timestamp Forgery**: User `uid_a` creates `alert_rules` with `createdAt` set to a past client timestamp -> `PERMISSION_DENIED`.
9. **Immutable Owner Mutation**: User `uid_a` updates `alert_rules` to change `userId` -> `PERMISSION_DENIED`.
10. **Value Type Poisoning**: User `uid_a` updates `alert_rules` setting `threshold: "invalid_string"` -> `PERMISSION_DENIED`.
11. **Unbounded Array Bomb**: User `uid_a` creates `saved_comparisons` with 50 items in `cityKeys` -> `PERMISSION_DENIED`.
12. **Self-Admin Promotion**: User `uid_a` writes `/admins/uid_a` -> `PERMISSION_DENIED`.
