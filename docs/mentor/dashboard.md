# Mentor Dashboard (`dashboard.md`)

Covers [`src/app/(app)/mentor/dashboard/`](../../src/app/(app)/mentor/dashboard/) (`3` files) and its backing server loader [`src/lib/mentor-workspace-data.ts`](../../src/lib/mentor-workspace-data.ts).

| File | Type | Purpose |
| :--- | :--- | :--- |
| [`loading.tsx`](../../src/app/(app)/mentor/dashboard/loading.tsx) | Server Component | Renders `<MentorDashboardSkeleton />` during route streaming |
| [`page.tsx`](../../src/app/(app)/mentor/dashboard/page.tsx) | Server Component | Auth check, resolves `?tab=`, fetches workspace + unread officer announcements |
| [`_components/mentor-dashboard-view.tsx`](../../src/app/(app)/mentor/dashboard/_components/mentor-dashboard-view.tsx) | Client Component (`2,023` lines) | Unified 4-tab mentor workspace (`overview`, `mentees`, `requests`, `sessions`) |

---

## Server Data Loading (`page.tsx` + `mentor-workspace-data.ts`)

1. **`page.tsx`** verifies `session` and `isMentorRole(session.role)` (else redirects to `/api/v1/auth/clear-session?next=%2Fmentor%2Fdashboard`).
2. Resolves `searchParams.tab` strictly against `["overview", "mentees", "requests", "sessions"]`, defaulting to `"overview"`.
3. Runs two parallel server loads:
   - `loadMentorWorkspaceData(mentorId)` (`src/lib/mentor-workspace-data.ts`)
   - `getOfficerBroadcastsForRecipient({ unreadOnly: true })` (`src/actions/governance.ts`)
4. Renders `OfficerAnnouncementPopup` (unread governance alerts) above `MentorDashboardView`.

### What `loadMentorWorkspaceData(mentorId)` Batches
Executed via `Promise.all` to avoid N+1 waterfalls:
- `getCachedUser(mentorId)` & `getCachedMentorProfile(mentorId)` — resolves `mentorName` and `mentorHeadline` (fallback chain: `mp.headline` → `user.mentorProfile.headline` → `${jobTitle} @ ${company}` → `"Alumni Mentor"`).
- `MentorCapacity.findOne({ mentorId })` — derives `maxMenteesLimit` (capped at `MAX_MENTEES_PER_MENTOR`), `activeMenteesCount`, `isIntakePaused`, and officer lock metadata (`intakeLock` when `pauseSource === "officer"`).
- Active `Mentorship` rows (populates `studentId`) — builds `activeMenteeOptions` and `menteesList` (batching `StudentProfile`, `Action`, `Session`, `MentorSession`, and `SharedNote`).
- `getCachedPendingRequestsCount(mentorId)` & pending `MentorshipRequest` rows — populates `pendingRequests` with serialized `StudentCareerProfileViewData`.
- `Session` + `MentorSession` rows — deduplicated and merged into chronological `sessions` with `editCutoffTime` (`end + 1 hour`) / `canEditMaterials`, plus selects the earliest active/future `upcomingSession`.
- `MentorTask.find({ mentorId, isDeleted: { $ne: true }, $or: [{ studentId: { $exists: false } }, { studentId: null }] })` — loads mentor-owned personal planner items (optionally linked to a mentee via `linkedMenteeId`).

---

## `MentorDashboardView` Architecture

### Workspace Tab Shell
Uses shared `WorkspaceBookmarks` to switch between `4` tabs without full-page reloads (syncs `?tab=` via `window.history.replaceState`):
- **`overview`:** Greeting, capacity status, officer intake-lock notice (when applicable), quick actions (`ScheduleSessionModal`, invite link modal), next upcoming session card (with top-left `<` `>` navigation, `SessionPrepChecklist`, copy link, and join gating), quick pending request inspection (`acceptMentorshipRequest` / `declineMentorshipRequest`), 4-row scrollable **Upcoming sessions** list (`max-h-[208px]`, filtered via `isSessionUpcoming()`, sorted earliest first, formatted as 24-hour `Mon Day · HH.MM`), and the **Daily Planner** (capped dynamically on `xl:` to the left column height when upcoming sessions exist and no requests are pending, with ongoing / completed / missed ledgers using `categorizeTasks()` from `src/lib/utils/tasks.ts` + inline quick-add, add modal, edit modal, delete, and toggle completion).
- **`mentees`:** Embeds `<MentorMenteesView embedded />` (see [`mentees.md`](./mentees.md)).
- **`requests`:** Embeds `<MentorRequestsList />` (see [`requests.md`](./requests.md)).
- **`sessions`:** Embeds `<MentorSessionsView embedded />` (see [`sessions.md`](./sessions.md)).

### Cross-Component Events & Timers
- Listens to `window` event `"alma:quick-action"` from `QuickJumpPalette`:
  - `type: "mentor-schedule"` opens `ScheduleSessionModal`.
  - `type: "mentor-tab"` switches to `overview` / `mentees` / `requests` / `sessions`.
- Maintains a `30s` `nowMs` tick so upcoming-session labels and task expiration stay fresh without reloading.
- Exported helper `ProgressRing` (SVG circular progress meter) and re-export `isTaskExpired` remain available for sibling/test imports.

### Server Actions Called Directly
- `src/actions/tasks.ts`: `toggleActionCompletion`, `createTaskAction`, `updateTaskAction`, `deleteTaskAction`
- `src/actions/mentorship.ts`: `acceptMentorshipRequest`, `declineMentorshipRequest`
- Modals opened from Overview: `ScheduleSessionModal`, `StudentCareerProfileModal`
