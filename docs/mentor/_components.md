# Mentor Shared Components (`_components.md`)

Covers [`src/app/(app)/mentor/_components/`](../../src/app/(app)/mentor/_components/) (`4` client components shared across the mentor portal).

| File | Active Callers | Purpose |
| :--- | :--- | :--- |
| [`mentor-header.tsx`](../../src/app/(app)/mentor/_components/mentor-header.tsx) | `mentor/layout.tsx` | Sticky top navigation shell for verified mentors |
| [`mentor-verification-pending.tsx`](../../src/app/(app)/mentor/_components/mentor-verification-pending.tsx) | `mentor/layout.tsx` | Locked onboarding/rejected screen shown until alumni verification is approved |
| [`schedule-session-modal.tsx`](../../src/app/(app)/mentor/_components/schedule-session-modal.tsx) | `MentorDashboardView`, `MentorSessionsView` | Primary 3-step session scheduler backed by `scheduleMentorshipSession` |
| [`create-session-modal.tsx`](../../src/app/(app)/mentor/_components/create-session-modal.tsx) | *None (currently unreferenced)* | Alternate REST-backed session modal (`/api/mentor/mentees` + `/api/sessions`) |

---

## `mentor-header.tsx` (`MentorHeader`)

- **Props:** `{ user: { name?: string; avatarUrl?: string }; pendingRequestsCount?: number }`.
- **Navigation Tabs (`3` top-level links):**
  - **Dashboard** (`/mentor/dashboard`) — highlighted on `/mentor`, `/mentor/dashboard`, `/mentor/mentees*`, `/mentor/requests*`, and `/mentor/sessions*`; shows numeric `pendingRequestsCount` badge when `> 0`.
  - **Job Board** (`/mentor/jobs`).
  - **Chat** (`/mentor/chat`) — shows a small burnt-orange indicator dot. When `useChatDrawer()` is mounted and the current route is not `/mentor/chat`, normal clicks open the slide-over chat drawer instead of navigating away (modifier-clicks still navigate normally).
- **Right Utility Cluster:**
  - `QuickJumpPalette` (`role="mentor"`) — emits `alma:quick-action` events handled by `MentorDashboardView`.
  - `NavNotifications` (`role="mentor"`).
  - `UserAccountMenu` linking to `/mentor/profile` (*"Profile & availability"*).
- **View Transitions:** Uses `viewTransitionName: "alma-site-header"` and `getNavTransitionTypes(pathname, tab.href)` for directional route transitions.

---

## `mentor-verification-pending.tsx` (`MentorVerificationPending`)

Rendered exclusively by `mentor/layout.tsx` whenever the mentor account is not verified (`pending` or `rejected`).

- **Props:** `user` (`id`, `name`, `email`, `verificationStatus`, `isVerified`) and optional `verification` (`institutionalIdentifier`, `graduationYear`, `degree`, `submittedAt`, `rejectionReason`, `status`, `documents[]`).
- **UI States:**
  - **Pending Review:** Editorial warm banner noting the Alumni Relations Office is reviewing submitted credentials and will email `user.email` upon decision.
  - **Rejected:** Rose banner surfacing `verification.rejectionReason` (fallback: *"Credential mismatch with university records."*).
- **Sections:**
  - Submitted credential summary grid (name, institutional ID, graduation year, submission date).
  - Attached document list with `View` links (`institutional_id_proof` / supporting docs) and KB size formatting.
  - 3-step verification progress tracker.
- **Actions:**
  - **Check Verification Status** calls `router.refresh()` (with an `800ms` spinner state) so `layout.tsx` re-checks MongoDB.
  - **Sign Out** calls `performClientLogout("/login")` (with progressive-enhancement form action `/api/v1/auth/logout`).

---

## `schedule-session-modal.tsx` (`ScheduleSessionModal`)

The active, shared **3-step** session scheduling modal built on `MultiStepModal` and `CircularClockPicker`.

- **Props:**
  - `isOpen`, `onClose`, `mentorId`
  - `activeMentees?: ActiveMenteeOption[]` (`id`, `name`, `major`, `avatarUrl?`)
  - `initialMenteeId?: string` (supports `"all"` or a specific mentee ID)
  - `onSuccess?: (session?) => void` (falls back to `window.location.reload()` when omitted)
- **Step Flow:**
  1. **Participant & Topic** — Select `"all"` (cohort call) or one active mentee, and enter a session title/topic (blocked if `activeMentees.length === 0`).
  2. **Date & Clock** — Quick date presets (*Tomorrow*, *In 3 days*, *Next week*) or date picker, plus `CircularClockPicker`:
     - Preset duration pills (`15m`, `30m`, `45m`, `60m`, `90m`) and **Custom** pill for any whole-minute duration (`15–240`).
     - Tracks `isDurationValid` via `onDurationValidityChange` and blocks advancing or submitting if duration is invalid or non-integer.
  3. **Room & Notes** — Video room URL (defaults to a generated `https://meet.alma.edu/session/...` placeholder) and optional collapsible preparation notes + file attachment.
- **Submission Flow:**
  1. If `noteFile` is attached, uploads first via `uploadSessionAttachmentAction(formData)` (Cloudinary).
  2. Calls `scheduleMentorshipSession(...)` (`src/actions/mentorship.ts`), which validates integer `durationMinutes` (`15–240`) and reserves 5-minute `MentorSessionSlot` buckets using `Math.ceil(duration / 5)`.
  3. Closes modal and invokes `onSuccess(session)` on success, or surfaces `res.error` inline without losing form state.

---

## `create-session-modal.tsx` (`CreateSessionModal`)

> **Status:** Currently has **zero callers** across `src/` (superseded by `ScheduleSessionModal`). Retained in the repository without modification.

- **Key Behavior (for reference):**
  - Multi-mentee selector (max `20` mentees) with debounced (`300ms`) fetch to `GET /api/mentor/mentees?q=...` and `AbortController` cleanup.
  - Validates host links with `validateMeetingLink()` from `src/lib/session-service.ts`.
  - Supports preset durations (`15, 30, 45, 60, 90, 120`) and a custom input field.
  - Posts directly to REST `POST /api/sessions` (which requires 5-minute duration increments).
