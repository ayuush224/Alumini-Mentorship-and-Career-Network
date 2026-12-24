# Mentor Mentees (`mentees.md`)

Covers [`src/app/(app)/mentor/mentees/`](../../src/app/(app)/mentor/mentees/) (`5` files). The `/mentor/mentees` route redirects to `/mentor/dashboard?tab=mentees`, where `MentorMenteesView` renders embedded inside `MentorDashboardView`.

| File | Type | Purpose |
| :--- | :--- | :--- |
| [`loading.tsx`](../../src/app/(app)/mentor/mentees/loading.tsx) | Server Component | Renders `<DualColumnCardsSkeleton label="Loading mentees..." />` |
| [`page.tsx`](../../src/app/(app)/mentor/mentees/page.tsx) | Server Component | Verifies mentor session, then redirects to `/mentor/dashboard?tab=mentees` |
| [`_components/mentor-mentees-view.tsx`](../../src/app/(app)/mentor/mentees/_components/mentor-mentees-view.tsx) | Client Component | Active mentee grid with dossier, task assignment, progress report, chat, and removal actions |
| [`_components/add-mentee-task-modal.tsx`](../../src/app/(app)/mentor/mentees/_components/add-mentee-task-modal.tsx) | Client Component | 2-step milestone assignment modal backed by `createTaskAction` |
| [`_components/mentee-report-modal.tsx`](../../src/app/(app)/mentor/mentees/_components/mentee-report-modal.tsx) | Client Component | Analytics & history modal (tasks, sessions, attachments, career focus snapshot) |

---

## Data Flow

`loadMentorWorkspaceData()` (`src/lib/mentor-workspace-data.ts`) loads active `Mentorship` records (`status: "active"`, `isDeleted: { $ne: true }`) and batches `StudentProfile`, mentor-assigned `Action` tasks, `Session`/`MentorSession` records, and `SharedNote` docs to build each `ActiveMenteeItem`:
- `id` (student `userId`), `mentorshipId`, `name`, `email?`, `avatarUrl?`, `major?`, `graduationYear?`, `startDate`
- `careerProfile`: serialized `StudentCareerProfileViewData`
- `report`: `MenteeReportData` (`totalTasks`, `completedTasks`, `pendingTasks`, `completionRate`, `tasks[]`, `totalSessions`, `completedSessions`, `scheduledSessions`, `totalMinutesMentored`, `sessions[]`)

---

## `MentorMenteesView` (`mentor-mentees-view.tsx`)

- **Props:** `mentees`, `embedded?`, `onGoToRequests?`. Syncs `menteesList` when `initialMentees` changes.
- **Per-Mentee Card Actions:**
  - **Identity click / Profile** → Opens `StudentCareerProfileModal` (read-only).
  - **+ Assign task** → Opens `AddMenteeTaskModal`.
  - **Report** → Opens `MenteeReportModal` (with shortcut callback `onOpenAddTask` to jump directly to milestone creation).
  - **Remove** → Opens shared `TerminateMentorshipModal` (`role="mentor"`), which removes the card locally on success, shows a capacity-restored toast banner, and calls `router.refresh()`.
  - **Message** → Links to `/mentor/chat?mentorshipId=...&menteeId=...`; when `useChatDrawer()` is active, normal clicks open the slide-over chat drawer pre-selected to that mentee.
- **Empty State:** Prompts mentor to check pending requests (calls `onGoToRequests()` when embedded, otherwise links to `/mentor/requests`).

---

## `AddMenteeTaskModal` (`add-mentee-task-modal.tsx`)

2-step modal built on `MultiStepModal`:
1. **Milestone:** Required `taskTitle` and optional `taskDescription`.
2. **Deadline:** Quick offset pills (`+2 days`, `+4 days`, `+1 week`, `+2 weeks`) or date input (`min` = today; defaults to `+4 days`), with preview sentence.
- Submits `createTaskAction({ title, description, dueDate, studentId: mentee.id, mentorshipId: mentee.mentorshipId, addedBy: "mentor" })` (`src/actions/tasks.ts`). Mentee earns `+20` reputation points upon completion.

---

## `MenteeReportModal` (`mentee-report-modal.tsx`)

Portaled modal (`ModalPortal`) with `Escape`/backdrop close and body scroll lock.
- **Header Ledger:** Completion %, Milestones (`completed/total`), Sessions count, and total Hours Mentored.
- **Tabs (`3`):**
  1. **Tasks:** Filterable (`all`, `ongoing`, `completed`, `missed`) using `categorizeTasks()` from `src/lib/utils/tasks.ts` and `formatRelativeTaskDate()` from `src/lib/utils/session-time.ts`.
  2. **Sessions:** Filterable (`all`, `completed`, `scheduled`), copyable meeting links, and attached `SharedNote` view/download links via `src/lib/chat-attachments.ts`.
  3. **Career focus:** Read-only snapshot of points, target industries, skills to develop, skills, projects, and experience counts.
