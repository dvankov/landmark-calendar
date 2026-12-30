# Security Specification — Landmark Creek Campaign Calendar

## 1. Data Invariants
1. Every document write requires an authenticated user with a verified email (`request.auth != null && request.auth.token.email_verified == true`).
2. Every document ID (`campaignId`, `userId`, `settingId`) must match `^[a-zA-Z0-9_\-]+$` and be at most 128 characters.
3. Campaigns MUST use one of the exact 7 allowed Bulgarian statuses: `Планира се`, `В подготовка`, `За одобрение`, `Одобрена`, `Публикувана`, `Отложена`, `Отменена`.
4. Campaign `createdBy` and `createdAt` are immutable after creation; `createdAt` and `updatedAt` MUST equal `request.time`.
5. Terminal state locking: once a campaign has `status == 'Отменена'`, non-admin users cannot update it; only an admin can override.
6. User profiles (`users/{userId}`) contain PII (`email`, `displayName`, `photoURL`) and are strictly restricted to `isOwner(userId)` or `isAdmin()`. Users cannot self-assign admin roles (`role` must strictly be `'member'`).
7. Notification settings (`users/{userId}/settings/{settingId}`) enforce parent user ownership (`isOwner(userId)`) and `exists(/databases/$(database)/documents/users/$(userId))`.
8. No blanket `allow list: if isSignedIn();` rules exist; every `allow list` validates `resource.data`.
9. Campaign visualizations (`campaigns/{campaignId}/visualizations/{vizId}`) enforce Master Gate relational sync to parent `/campaigns/{campaignId}`, restrict `vizId == 'facebook'`, forbid `list`, allow `feedFormat in ['single', 'carousel', 'video']` (storing only a compressed WebP poster frame in `singleImageUrl`, optional `videoDuration` `M:SS`, and optional planning notes `singlePlanNote` / card `planNote` bounded `<= 500` chars, never raw video blobs), bound every string/image data URL and carousel card array (`<= 10`), enforce `updatedBy == request.auth.uid`, and lock writes when the parent campaign has `status == 'Отменена'` (unless admin).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unauthenticated campaign create**: `auth = null`, valid Campaign payload -> `PERMISSION_DENIED`.
2. **Unverified email admin spoof**: `auth = { uid: 'u1', token: { email: 'd.vankov@outlook.com', email_verified: false } }` -> `PERMISSION_DENIED`.
3. **Ghost/shadow field injection on create**: Valid Campaign + `{ isVerified: true }` -> `PERMISSION_DENIED` (`hasOnly` check).
4. **Identity spoofing (`createdBy` mismatch)**: `auth.uid = 'u1'`, payload `createdBy = 'u2'` -> `PERMISSION_DENIED`.
5. **Invalid status enum value**: Campaign with `status: 'Изтрита'` -> `PERMISSION_DENIED`.
6. **Oversized string DoW attack**: Campaign `title` with 500 chars (> 200) -> `PERMISSION_DENIED`.
7. **Unbounded array injection**: Campaign `channels` with 15 elements (> 10) -> `PERMISSION_DENIED`.
8. **Poisoned document ID**: `campaignId = 'bad/id with spaces!@#'` -> `PERMISSION_DENIED`.
9. **Client-spoofed timestamp**: `createdAt` set to a past client timestamp instead of `request.time` -> `PERMISSION_DENIED`.
10. **Terminal state mutation by non-admin**: Non-admin updating campaign whose `existing().status == 'Отменена'` -> `PERMISSION_DENIED`.
11. **PII cross-user read**: `u1` attempting `get` on `users/u2` -> `PERMISSION_DENIED`.
12. **Self-assigned privilege escalation**: `u1` creating `users/u1` with `role: 'admin'` -> `PERMISSION_DENIED`.
13. **Orphaned / oversized visualization write**: Writing `campaigns/nonexistent/visualizations/facebook` or injecting `> 10` carousel cards or arbitrary `vizId` -> `PERMISSION_DENIED`.
