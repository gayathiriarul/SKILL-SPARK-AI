# SkillsPark AI Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity Isolation**: Every user-owned document must bind `uid` strictly to `request.auth.uid` with `request.auth.token.email_verified == true`.
2. **Master Gate**: No subcollection record (`private`, `resumes`, `roleRecommendations`, `targetRequirements`, `skills`, `trainingModules`, `projects`, `resumeDrafts`, `interviewPreps`) may exist without a valid parent `/users/{userId}` document owned by `request.auth.uid`.
3. **PII Split Isolation**: Personal details (`email`, `college`, `degree`, `name`) reside strictly in `/users/{userId}/private/{docId}` and are readable/writable only by the verified owner.
4. **Temporal & Ownership Immutability**: `createdAt` must equal `request.time` on creation and never change on update; `updatedAt` must equal `request.time` on every write; `uid` is immutable.
5. **Bounded Payloads & Strict Schemas**: Every document enforces `hasAll` and `hasOnly` key allowlists, string `.size()` ceilings, array `.size()` ceilings, and valid document IDs (`^[a-zA-Z0-9_-]+$`, <= 128 chars).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated Write**: Creating `/users/u1` without `request.auth` -> `PERMISSION_DENIED`.
2. **Unverified Email Spoof**: Writing `/users/u1/private/profile` with `email_verified: false` -> `PERMISSION_DENIED`.
3. **Cross-Tenant Read/Write**: User `u2` reading or writing `/users/u1/private/profile` -> `PERMISSION_DENIED`.
4. **Blanket User Enumeration**: Attempting `list` on `/users` -> `PERMISSION_DENIED`.
5. **Orphaned Subcollection Write**: Creating `/users/u1/resumes/r1` when `/users/u1` parent document does not exist -> `PERMISSION_DENIED`.
6. **Shadow / Ghost Field Injection**: Creating a `SkillGapItem` with an extra undeclared field `isAdmin: true` -> `PERMISSION_DENIED`.
7. **Ownership Spoofing**: Creating `/users/u1/projects/p1` with `uid: "u2"` -> `PERMISSION_DENIED`.
8. **Immutable Field Tampering**: Updating `SkillGapItem` while changing `createdAt` or `uid` -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Creating `ResumeAnalysis` with `createdAt` set to a past client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
10. **ID Poisoning**: Creating a project document with a 500-character or special-character document ID (`../etc/passwd`) -> `PERMISSION_DENIED`.
11. **Value Type / Size Poisoning**: Updating `StudentProfile.name` to a number or a 10,000-character string -> `PERMISSION_DENIED`.
12. **Unbounded Array Attack**: Submitting `interestedDomains` with 100 entries or non-string first element `[123]` -> `PERMISSION_DENIED`.
