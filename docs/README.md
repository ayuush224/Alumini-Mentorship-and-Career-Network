# Alma Documentation & Data Models Reference

Welcome to the **`docs/`** directory for **Alma** (*Verified Alumni Mentorship & Career Network* — EduRev P11). This README indexes all project documentation and provides a complete reference for every MongoDB/Mongoose data model in [`src/lib/models/`](../src/lib/models/index.ts).

---

## Documentation Index

| Document | Purpose |
| :--- | :--- |
| [`PRD.md`](./PRD.md) | Product Requirements Document, goals, stakeholders, and user journeys |
| [`SRS.md`](./SRS.md) | Software Requirements Specification, functional rules (M1–M10), and state machines |
| [`System_Architecture.md`](./System_Architecture.md) | High-level system architecture, security boundaries, and invariants |
| [`Database_Design.md`](./Database_Design.md) | Canonical MongoDB collections, schema specifications, and index design |
| [`API_Specification.yaml`](./API_Specification.yaml) | OpenAPI 3.1 REST endpoint and payload specification |
| [`Messaging_and_Pusher_Guide.md`](./Messaging_and_Pusher_Guide.md) | End-to-end guide for Pusher WebSockets, 1-on-1 chat, Cloudinary attachments, and cohort broadcasts/polls |
| [`RECOMMENDATION_ENGINE.md`](./RECOMMENDATION_ENGINE.md) | Multi-attribute + semantic mentor matching and scoring documentation |
| [`performance.md`](./performance.md) | Caching, indexing, and latency optimization notes |
| [`Caching_Redis_LocalStorage_and_Cookies_Guide.md`](./Caching_Redis_LocalStorage_and_Cookies_Guide.md) | Detailed code-level guide for Upstash Redis, Next.js/in-memory caches, HTTP cookies, and `localStorage` |
| [`Student_Directory_Guide.md`](./Student_Directory_Guide.md) | Complete breakdown of all 21 files inside `src/app/(app)/student/` |
| [`alumni_relation_officer_plan.md`](./alumni_relation_officer_plan.md) | Alumni Relations Officer governance, verification, and monitoring workflows |
| [`PROJECT_SUMMARY_FOR_PPT.md`](./PROJECT_SUMMARY_FOR_PPT.md) | Presentation-ready architecture, security, and feature summary |
| [`P11_Project_Source.md`](./P11_Project_Source.md) | Original EduRev Project 11 baseline context |
| [`../README.md`](../README.md) & [`../AGENTS.md`](../AGENTS.md) | Root project setup, environment variables, and engineering invariants |

---

## Data Models Overview

All Mongoose models live in [`src/lib/models/`](../src/lib/models/index.ts) and are re-exported from [`src/lib/models.ts`](../src/lib/models.ts). Across the **13 model files**, there are **32 Mongoose models** organized by module (`M1`–`M10` + Core Auth & Tenancy).

```mermaid
erDiagram
    Institution ||--o{ User : "scopes (institutionId)"
    User ||--o| StudentProfile : "1:1 student profile"
    User ||--o| MentorProfile : "1:1 alumni mentor profile"
    User ||--o| MentorCapacity : "1:1 capacity limit"
    User ||--o{ AuthRefreshToken : "token families"
    User ||--o{ VerificationRequest : "submits credentials"
    VerificationRequest ||--o{ VerificationDocument : "attaches proof files"

    User ||--o{ MentorshipGoalRequest : "defines search intent"
    MentorshipGoalRequest ||--o{ RecommendationSnapshot : "ranks mentors"

    User ||--o{ MentorshipRequest : "requests intro"
    User ||--o{ Mentorship : "active pairing"
    Mentorship ||--o{ Message : "1-on-1 chat"
    Mentorship ||--o{ Feedback : "session and mentorship ratings"
    Mentorship ||--o{ EngagementSnapshot : "health checks"

    User ||--o{ Broadcast : "cohort announcements and polls"
    User ||--o{ Session : "general / legacy sessions"
    User ||--o{ MentorSession : "validated bookings"
    MentorSession ||--o{ MentorSessionSlot : "5-min overlap guard"
    Session ||--o| SharedNote : "attached guidance note"

    User ||--o{ Goal : "student goals"
    Goal ||--o{ Action : "milestones / tasks"
```

---

## 1. Core Identity, Profiles & Multi-Tenancy

| Model | Source | Collection | Purpose & Stored Fields |
| :--- | :--- | :--- | :--- |
| **`Institution`** | [`Institution.ts`](../src/lib/models/Institution.ts#L7-L75) | `institutions` | **Tenant scope & institutional configuration.** Stores `name`, unique uppercase `code`, `domain`, `status` (`active` / `inactive`), `officeLocation`, `officeHours`, and `settings` (`allowStudentScheduling`, `requireAdminVerification`, `maxPendingRequestsPerStudent`, `defaultMaxMentees`). Used by officer governance actions. |
| **`User`** | [`User.ts`](../src/lib/models/User.ts#L561-L679) | `users` *(see note on Better Auth `"user"`)* | **Core account & RBAC identity.** Stores `email` (unique), `password`, `name`, `designation`, `avatarUrl`, `bannerUrl`, `role` (`student`, `alumni`, `administrator`, `alumni_relations_officer`, `placement_officer`, `alumni_mentor`), `institutionId`, `twoFactorEnabled`, `twoFactorSecret`, `verificationStatus` (`pending` / `verified` / `rejected`), `isVerified`, `isDeleted`, plus optional embedded `studentProfile` and `mentorProfile` subdocuments. |
| **`StudentProfile`** | [`User.ts`](../src/lib/models/User.ts#L164-L242) | `studentprofiles` | **Standalone student career & portfolio profile.** Linked 1:1 via unique `userId`. Stores `avatarUrl`/`avatarPublicId`, `bannerUrl`/`bannerPublicId`, `bio`, `cgpa` (`0–10`), `skills[]`, `achievements[]`, `extracurriculars[]`, `totalPoints` (gamification total), `projects[]`, `experience[]`, `major`, `department`, `graduationYear`, `targetIndustries[]`, `skillsToDevelop[]`, `targetJobRole`, `careerGoals`, `knowledgeGaps[]`, `problemDescription`, `preferredLanguage`, `meetingPreference` (`remote` / `in_person` / `hybrid`), `availabilitySchedule[]`, `codingProfiles[]`, `socialLinks[]`, `otherLinks[]`. |
| **`MentorProfile`** *(aliases: `AlumniProfile`, `Alumnus`)* | [`User.ts`](../src/lib/models/User.ts#L470-L696) | `alumniprofiles` | **Standalone verified alumni mentor profile.** Linked 1:1 via unique `userId`. Stores `avatarUrl`/`avatarPublicId`, `bannerUrl`/`bannerPublicId`, `bio`, `headline`, `availability` (`open` / `waitlist` / `stopped`), `skills[]` (`{ name, endorsements }`), `mentorshipAreas[]`, `experience[]`, `currentCompany`, `featuredWork[]`, `reviews[]` (`menteeId`, `rating`, `quote`, `date`, `outcome`), `totalMentees`, `sessionsCompleted`, `company`, `jobTitle`, `industry`, `expertiseTags[]`, `department`, `graduationYear`, `yearsOfExperience`, `skillsCanTeach[]`, `topicsCanMentor[]`, `mentoringExperience`, `preferredMentoringStyle`, `languages[]`, `meetingPreference`, `timezone`, `availabilitySchedule[]`, `reliabilityStats`, `capabilityEmbedding[]` (semantic matching vector), `averageRating` (`1–5`), `reviewCount`, `isVerified`, `verifiedAt`. |

> **Profile & Auth Storage Notes:**
> - `StudentProfile` and `MentorProfile` exist both as embedded subdocuments on `User` and as standalone collections (`studentprofiles`, `alumniprofiles`). Profile and feedback actions synchronize both when updating fields or ratings.
> - Better Auth ([`src/lib/auth.ts`](../src/lib/auth.ts)) is configured against the MongoDB driver, and [`src/lib/app-tokens.ts`](../src/lib/app-tokens.ts#L158) includes a fallback lookup on the `"user"` collection alongside Mongoose's `User` (`users`).

---

## 2. Authentication & Security ([`Auth.ts`](../src/lib/models/Auth.ts))

| Model | Collection | Purpose & Stored Fields |
| :--- | :--- | :--- |
| **`AuthRefreshToken`** | `authrefreshtokens` | **30-day rotating refresh token family store.** Stores `tokenHash` (SHA-256 digest), `family` (rotation family identifier), `userId` (ref `User`), `expiresAt` (Mongo TTL `expires: 0`), `revokedAt`, `createdAt`. Used in [`src/lib/app-tokens.ts`](../src/lib/app-tokens.ts) to rotate tokens and revoke the entire `family` if a revoked token is replayed. |
| **`AuthRateLimit`** | `authratelimits` | **Endpoint rate-limiting buckets.** Stores unique `key` (IP + path bucket), `attempts`, and `resetAt` (Mongo TTL `expires: 0`). Used in [`src/lib/auth-security.ts`](../src/lib/auth-security.ts). |
| **`AuthEmailOtp`** | `authemailotps` | **One-time email verification & recovery codes.** Stores `email`, `otp`, `attempts`, `expiresAt` (Mongo TTL `expires: 0`), `createdAt`. Used for signup verification, OTP sign-in, and password reset endpoints. |

---

## 3. Alumni Verification & Taxonomy — M1 ([`Verification.ts`](../src/lib/models/Verification.ts))

| Model | Collection | Purpose & Stored Fields |
| :--- | :--- | :--- |
| **`ExpertiseTag`** | `expertise_tags` | **Institution-controlled skill/topic taxonomy.** Stores `institutionId`, `name` (unique per `institutionId`), `category`, `status` (`active` / `archived`). |
| **`VerificationDocument`** | `verification_documents` | **Quarantined verification proof files.** Linked to `userId` and `verificationRequestId`. Stores `institutionId`, `documentType` (`institutional_id_proof`, `additional_document`), `objectKey`, `fileName`, `fileUrl`, `declaredContentType`, `detectedContentType`, `sizeBytes`, `status` (`pending_upload` / `validating` / `approved` / `rejected`), `validationMessage`, `uploadedAt`, `validatedAt`, `scannedAt`. |
| **`VerificationRequest`** | `verification_requests` | **Alumni credential review queue.** Stores `institutionId`, `alumnusId`, `userId`, `institutionalIdentifier`, `graduationYear`, `degree`, `status` (`pending` / `verified` / `rejected`), `submittedAt`, `decidedAt`, `decidedBy`, `rejectionReason`, and `documents[]` (refs to `VerificationDocument`). |

---

## 4. Capacity, Matching & Mentorship Lifecycle — M2, M4, M5

| Model | Source | Collection | Purpose & Stored Fields |
| :--- | :--- | :--- | :--- |
| **`MentorCapacity`** | [`Mentorship.ts`](../src/lib/models/Mentorship.ts#L227-L301) | `mentorcapacities` | **Enforces Invariant 1 (Mentor Capacity Never Exceeded).** Linked 1:1 via unique `mentorId`. Stores `maxMentees`, `activeMentees`, `pendingReservations`, `acceptingRequests`, and `status` (`available` / `near_capacity` / `at_capacity` / `paused`). Updated atomically when accepting requests or terminating mentorships. |
| **`MentorshipRequest`** | [`Mentorship.ts`](../src/lib/models/Mentorship.ts#L7-L49) | `mentorshiprequests` | **Student intro requests to mentors.** Stores `studentId`, `mentorId`, `status` (`pending` / `accepted` / `declined`), and `message`. Indexed on `{ studentId, mentorId, status }` to prevent duplicate pending requests and throttle student request counts. |
| **`Mentorship`** | [`Mentorship.ts`](../src/lib/models/Mentorship.ts#L55-L113) | `mentorships` | **Core mentor–student pairing record.** Stores `studentId`, `mentorId`, `startDate`, `status` (`active` / `completed` / `terminated`), and `isDeleted`. Gates 1-on-1 chat, Pusher `private-chat-*` auth, shared notes, session booking, and feedback. |
| **`AvailabilityWindow`** | [`Mentorship.ts`](../src/lib/models/Mentorship.ts#L307-L382) | `availability_windows` | **Recurring or calendar availability windows (M2).** Stores `institutionId`, `alumnusId`, `mentorId`, `dayOfWeek` (`0–6`), `startTime`/`endTime`, `startAt`/`endAt`, `timezone`, `recurring`, `isDeleted`. *(Schema defined in `Mentorship.ts`; active matching currently reads `MentorProfile.availabilitySchedule`.)* |
| **`MentorshipGoalRequest`** | [`MentorshipGoalRequest.ts`](../src/lib/models/MentorshipGoalRequest.ts#L18-L122) | `mentorship_goal_requests` | **Structured student mentorship intent for recommendations.** Stores `studentId`, `institutionId`, `title`, `goal`, `needs[]`, `targetRole`, `targetIndustry`, `problemDescription`, `preferredMentoringStyle`, `preferredLanguage`, `meetingPreference`, `availabilitySchedule[]`, `status` (`active` / `draft` / `fulfilled` / `archived`), and `embedding[]`. Used in `/api/v1/mentorships/recommendations`. |
| **`RecommendationSnapshot`** | [`RecommendationSnapshot.ts`](../src/lib/models/RecommendationSnapshot.ts#L53-L137) | `recommendation_snapshots` | **Explainable recommendation audit & outcome log.** Linked to `requestId` (`MentorshipGoalRequest`) and `studentId`. Stores `recommendedMentors[]` (`mentorId`, `rank`, `finalScore`, 8-dimension `scoreBreakdown`: `semantic`, `skillCoverage`, `careerRelevance`, `mentoringCapability`, `seniority`, `availability`, `reliability`, `rating`, plus `reasons[]`), `selectedMentorId`, `requestOutcome` (`none` / `requested` / `accepted` / `rejected` / `session_completed` / `goal_achieved`), `weightsUsed` (Map), and `generatedAt`. |

---

## 5. Dual-Layer Session Scheduling — M6

Alma uses two session collections to support both general mentorship/cohort scheduling and race-safe slot booking:

| Model | Source | Collection | Purpose & Stored Fields |
| :--- | :--- | :--- | :--- |
| **`Session`** | [`Mentorship.ts`](../src/lib/models/Mentorship.ts#L119-L297) | `sessions` | **General & cohort mentorship session record.** Stores `mentorId`, `menteeId` (nullable for group sessions), `isAllMentees`, `title`, `date`, `time`, `durationMinutes` (`15–240`), `location`, `status` (`scheduled` / `completed` / `cancelled`), `noteId` (ref `SharedNote`), `isDeleted`, and `prerequisites[]`. Used by shared notes, officer activity/inactivity checks, and mentorship timelines. |
| **`MentorSession`** | [`MentorSession.ts`](../src/lib/models/MentorSession.ts#L7-L134) | `mentorsessions` | **High-concurrency validated session booking.** Stores `mentorId`, `menteeIds[]` (1:1 or group), `topic` (max 120 chars), `startTime`, `endTime`, `durationMinutes` (`15–240`), allow-listed `meetingLink` (`meet.google.com`, `zoom.us`, `meet.jit.si`, `8x8.vc`), `status` (`scheduled` / `cancelled` / `completed`), and partial-unique `requestId` (idempotency key per mentor). Used by `/api/sessions`. |
| **`MentorSessionSlot`** | [`MentorSession.ts`](../src/lib/models/MentorSession.ts#L96-L138) | `mentorsessionslots` | **Atomic 5-minute overlap guard.** Stores `mentorId`, `slot` (5-minute rounded `Date` bucket), and `sessionId`. A **unique index `{ mentorId: 1, slot: 1 }`** prevents concurrent booking requests from double-booking a mentor; cancelling a session removes its slot records. |

---

## 6. Goals, Action Items & Feedback — M3, M7

| Model | Source | Collection | Purpose & Stored Fields |
| :--- | :--- | :--- | :--- |
| **`Goal`** | [`Tasks.ts`](../src/lib/models/Tasks.ts#L7-L36) | `goals` | **Student high-level goals.** Stores `studentId`, `title`, and `deadline`. Displayed on student dashboards and profiles. |
| **`CareerGoal`** | [`Tasks.ts`](../src/lib/models/Tasks.ts#L162-L230) | `career_goals` | **Canonical M3 career milestone schema.** Stores `institutionId`, `studentId`, `studentProfileId`, `title`, `description`, `status` (`not_started` / `in_progress` / `completed`), `deadline`, `skills[]`. *(Defined in `Tasks.ts` alongside `Goal`.)* |
| **`Action`** *(aliases: `ActionItem`, `Task`, `MentorTask`)* | [`Tasks.ts`](../src/lib/models/Tasks.ts#L42-L241) | `actions` | **Universal task & mentorship action item.** Stores `title`, `description`, `dueDate`, `completed`, `completedAt`, `studentId`, `mentorId`, `goalId`, `mentorshipId`, `addedBy` (`student` / `mentor`), `status` (`active` / `archived`), `pointsAwarded`, and `isDeleted`. Powers daily planner tasks, shared mentorship action items, and student gamification points. |
| **`Feedback`** | [`Feedback.ts`](../src/lib/models/Feedback.ts#L7-L100) | `feedback` | **Bidirectional & post-session ratings.** Stores `institutionId`, `mentorId`, `mentorshipId`, `sessionId` (ref `Session`), `submittedBy`, `submittedByRole` (`student` / `mentor`), `rating` (`1–5`), `comments`, optional `aspects` (`preparation`, `punctuality`, `guidanceQuality`, `actionability`), and `submittedAt`. A partial unique index `{ sessionId: 1, submittedBy: 1 }` prevents duplicate ratings per session (enforced with the 24-hour post-session rating window to compute mentor `averageRating`). |

---

## 7. Messaging, Shared Notes & Cohort Broadcasts — M9

| Model | Source | Collection | Purpose & Stored Fields |
| :--- | :--- | :--- | :--- |
| **`Message`** | [`Communication.ts`](../src/lib/models/Communication.ts#L7-L95) | `messages` | **1-on-1 mentorship chat messages.** Stores `mentorshipId`, `senderId`, `senderRole` (`student` / `mentor`), `content` (max 4000 chars), Cloudinary attachment metadata (`fileUrl`, `fileName`, `fileType`, `fileSize`), and WhatsApp-style edit/delete tombstones (`isEdited`, `editedAt`, `isDeleted`, `deletedAt`). Indexed on `{ mentorshipId: 1, createdAt: -1 }`. |
| **`SharedNote`** | [`Communication.ts`](../src/lib/models/Communication.ts#L101-L188) | `sharednotes` | **Mentor guidance notes & study resources.** Stores `mentorId`, `menteeId` (nullable), `isAllMentees`, `sessionId`, `title` (max 200), `content` (max 10000), and optional attachment (`fileUrl`, `fileName`, `fileType`, `fileSize`). |
| **`Broadcast`** | [`Broadcast.ts`](../src/lib/models/Broadcast.ts#L27-L101) | `broadcasts` | **Cohort-wide announcements & interactive polls.** Stores `mentorId`, `institutionId`, `content` (max 5000 chars), `pinned`, and embedded `poll` (`question`, `options[]` `{ id, text }`, `allowMultipleAnswers`, `showVotersToMentees`, `isClosed`, `votes[]` `{ studentId, optionIds, votedAt }`). Used by [`src/actions/broadcast.ts`](../src/actions/broadcast.ts). |

---

## 8. Analytics, Health Monitoring, Governance & Outbox — M4, M8, M10 ([`Analytics.ts`](../src/lib/models/Analytics.ts))

| Model | Collection | Purpose & Stored Fields |
| :--- | :--- | :--- |
| **`MatchScore`** | `match_scores` | **Canonical M4 pair match snapshot schema.** Stores `institutionId`, `studentProfileId`, `studentId`, `alumnusId`, `mentorId`, `score` (`0–100`), `rank`, `reasons[]`, `matchingVersion`, `generatedAt`. *(The active v2 recommender persists `RecommendationSnapshot`.)* |
| **`EngagementSnapshot`** | `engagement_snapshots` | **Mentorship health & nudge cooldown tracking (M8).** Stores `institutionId`, `mentorshipId`, `status` (`thriving` / `healthy` / `at_risk` / `stalled`), `score`, `lastMeaningfulActivityAt`, `daysSinceLastActivity`, `criteriaVersion`, `nudgeIssuedAt`, `assessedAt`. Used in [`src/actions/officer.ts`](../src/actions/officer.ts). |
| **`PlacementOutcome`** | `placement_outcomes` | **Placement outcome correlation schema (M10).** Stores `institutionId`, `studentId`, `studentProfileId`, `company`, `role`, `industry`, `offerDate`, `verifiedByInstitution`, `mentorshipAssisted`. |
| **`ProgrammeConfiguration`** | `programme_configurations` | **Institution-level programme policy schema.** Unique `institutionId`. Stores `maxPendingRequestsPerStudent`, `requestExpiryDays`, `defaultMaxMentees`, `inactivityNudgeDays`, `nudgeCooldownDays`, `allowStudentScheduling`, `requireAdminVerification`, `updatedBy`. |
| **`AuditEntry`** *(alias: `AuditLog`)* | `audit_entries` | **Immutable compliance & governance audit log.** Stores `institutionId`, `actorId`, `actorRole`, `action`, `resource`, `resourceId`, `details` (`Mixed`), `ipAddress`, `userAgent`, `timestamp`. Actively written across officer actions, broadcasts, and mentorship lifecycle events. |
| **`OutboxEvent`** | `outbox_events` | **Transactional outbox schema for reliable async events.** Stores `institutionId`, `eventType`, `payload` (`Mixed`), `status` (`pending` / `dispatched` / `failed`), `attempts`, `error`, `dispatchedAt`. |

---

## Key Schema Hooks, TTLs & Concurrency Guards

1. **Automatic Soft-Delete Filtering (`pre` hooks):** `User`, `Mentorship`, `Session`, and `Action` automatically inject `isDeleted: { $ne: true }` on `find`, `findOne`, and `countDocuments` queries unless `isDeleted` is explicitly queried. *(Note: `Message` uses `isDeleted` as a WhatsApp-style tombstone flag without a query hook so deleted placeholders remain visible in chat history.)*
2. **Automatic `completedAt` Sync:** `ActionSchema.pre("save")` sets `completedAt` when `completed` becomes `true` and clears it when unchecked.
3. **MongoDB TTL Auto-Cleanup (`expires: 0`):** `AuthRefreshToken.expiresAt`, `AuthRateLimit.resetAt`, and `AuthEmailOtp.expiresAt` automatically expire stale auth records in MongoDB.
4. **Unique Race-Condition Guards:**
   - `MentorSessionSlot`: `{ mentorId: 1, slot: 1 }` unique index blocks concurrent overlapping bookings.
   - `MentorSession`: `{ mentorId: 1, requestId: 1 }` partial unique index provides booking idempotency.
   - `Feedback`: `{ sessionId: 1, submittedBy: 1 }` partial unique index prevents duplicate ratings per session.
   - `ExpertiseTag`: `{ institutionId: 1, name: 1 }` unique index prevents duplicate tags per institution.
