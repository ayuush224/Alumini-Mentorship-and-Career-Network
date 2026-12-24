# Mentor Requests (`requests.md`)

Covers [`src/app/(app)/mentor/requests/`](../../src/app/(app)/mentor/requests/) (`4` files). The `/mentor/requests` route itself redirects to `/mentor/dashboard?tab=requests`, where `MentorRequestsList` runs inside `MentorDashboardView`.

| File | Type | Purpose |
| :--- | :--- | :--- |
| [`loading.tsx`](../../src/app/(app)/mentor/requests/loading.tsx) | Server Component | Renders `<DualColumnCardsSkeleton label="Loading mentorship requests..." />` |
| [`page.tsx`](../../src/app/(app)/mentor/requests/page.tsx) | Server Component | Verifies mentor session, then redirects to `/mentor/dashboard?tab=requests` |
| [`_components/mentor-requests-list.tsx`](../../src/app/(app)/mentor/requests/_components/mentor-requests-list.tsx) | Client Component | Capacity banner, officer-stop alert, incoming request cards, accept/decline actions |
| [`_components/student-career-profile-modal.tsx`](../../src/app/(app)/mentor/requests/_components/student-career-profile-modal.tsx) | Client Component | Full student career dossier modal (shared across Requests, Mentees, and Overview) |

---

## `MentorRequestsList` (`mentor-requests-list.tsx`)

- **Props:** `initialRequests`, `activeMenteesCount`, `maxMenteesLimit`, `isIntakePaused?`, `intakeLock?`.
- **Capacity & Lock Banner:**
  - Displays `activeCount / maxMenteesLimit` with visual seat squares (up to `8` rendered) and open-seat count.
  - Disables acceptance (`acceptDisabled`) whenever any of the following is true:
    - `activeCount >= maxMenteesLimit` (*"Capacity Reached"*)
    - `isIntakePaused` (*"Intake Paused"*)
    - `intakeLock.stoppedByOfficer` (*"Stopped by Officer"*, with an additional rose banner showing officer name and reason note)
  - Declining remains enabled even when intake is locked or full.
- **Request Cards:**
  - Clicking a card opens `StudentCareerProfileModal` with `requestMessage`, `requestCreatedAt`, and footer **Accept**/**Decline** callbacks.
  - Action buttons stop event propagation so single-click **Accept Intro** / **Decline** work directly from the list.
- **Server Actions (`src/actions/mentorship.ts`):**
  - `acceptMentorshipRequest(requestId)` — enforces **Invariant 1** via Upstash Redis distributed lock (`acquireMentorLock`) and atomic MongoDB capacity check (`$expr: { $lt: ["$activeMentees", "$maxMentees"] }`), creates the active `Mentorship`, invalidates the mentor directory cache, and triggers `syncMentorProfileToMlService`. On success, removes the request from local state and increments `activeCount`.
  - `declineMentorshipRequest(requestId)` — marks the request declined and removes it from the queue.

---

## `StudentCareerProfileModal` (`student-career-profile-modal.tsx`)

Reusable verified student dossier modal rendered in:
- `MentorRequestsList` (with optional `onAccept` / `onDecline` buttons and `requestMessage`)
- `MentorMenteesView` (read-only dossier inspection)
- `MentorDashboardView` (Overview quick inspection)

- **UI & Accessibility:** Portaled via `ModalPortal`, closes on `Escape` or backdrop click, locks `document.body.style.overflow`.
- **Displayed Fields:** Identity header (avatar/initials, major, graduation year, CGPA, reputation points, optional `officerContactEmail` when used in officer views), intro message quote (when present), bio, skills, projects, experience (`formatExperienceDate`), target industries, skills to develop, coding profiles, social links, and other links.
