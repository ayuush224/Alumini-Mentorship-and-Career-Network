# Mentor Portal Architecture & Data Flow (`docs/mentor/`)

This folder documents the entire **Alumni Mentor Portal** located at [`src/app/(app)/mentor/`](../../src/app/(app)/mentor/). Every subfolder has its own dedicated guide covering its live files, components, Server Actions, API calls, and data flow.

> **Source of truth:** All documents in `docs/mentor/` reflect the live codebase inside `src/app/(app)/mentor/` (`31` code files). Note that `/mentor/mentees`, `/mentor/requests`, and `/mentor/sessions` are now redirect stubs pointing to tabs inside `/mentor/dashboard?tab=...`.

---

## Documentation Index

| Guide | Covers Folder | Route(s) |
| :--- | :--- | :--- |
| [`_components.md`](./_components.md) | `src/app/(app)/mentor/_components/` (`4` files) | Shared shell header, verification lock screen, session modals |
| [`dashboard.md`](./dashboard.md) | `src/app/(app)/mentor/dashboard/` (`3` files) | `/mentor/dashboard` (`?tab=overview\|mentees\|requests\|sessions`) |
| [`mentees.md`](./mentees.md) | `src/app/(app)/mentor/mentees/` (`5` files) | `/mentor/mentees` → redirects to `/mentor/dashboard?tab=mentees` |
| [`requests.md`](./requests.md) | `src/app/(app)/mentor/requests/` (`4` files) | `/mentor/requests` → redirects to `/mentor/dashboard?tab=requests` |
| [`sessions.md`](./sessions.md) | `src/app/(app)/mentor/sessions/` (`3` files) | `/mentor/sessions` → redirects to `/mentor/dashboard?tab=sessions` |
| [`jobs.md`](./jobs.md) | `src/app/(app)/mentor/jobs/` (`3` files) | `/mentor/jobs` |
| [`chat.md`](./chat.md) | `src/app/(app)/mentor/chat/` (`4` files) | `/mentor/chat` |
| [`profile.md`](./profile.md) | `src/app/(app)/mentor/profile/` (`3` files) | `/mentor/profile` |
| [`quick-jump.md`](./quick-jump.md) | `src/components/shared/quick-jump-palette.tsx` + header/dashboard wiring | Global `⌘K` / `Ctrl+K` command palette (`mentor`, `student`, `officer`) |

---

## Root Files (`src/app/(app)/mentor/`)

| File | Type | Responsibility |
| :--- | :--- | :--- |
| [`layout.tsx`](../../src/app/(app)/mentor/layout.tsx) | Server Component (`force-dynamic`) | Validates session + mentor role via `verifySessionUser()` & `isMentorRole()`, loads `getCachedMentorProfile`, `getCachedPendingRequestsCount`, and latest `VerificationRequest` (populated with `documents`), self-heals `User.isVerified`/`verificationStatus` if already verified elsewhere, renders `MentorVerificationPending` until verified, or wraps verified children in `ChatDrawerProvider` → `WorkspaceMainShell` + `MentorHeader`. |
| [`page.tsx`](../../src/app/(app)/mentor/page.tsx) | Server Component | Immediately redirects `/mentor` → `/mentor/dashboard`. |

---

## High-Level System Architecture

```mermaid
flowchart TD
    Proxy["src/proxy.ts (Portal Isolation)"] --> Layout["mentor/layout.tsx (force-dynamic)"]
    Layout --> Auth{"verifySessionUser() + isMentorRole()"}
    Auth -- "Invalid / Wrong Role" --> Clear["/api/v1/auth/clear-session?next=..."]
    Auth -- "Valid Mentor" --> Verif{"Verified? (User / VerificationRequest / MentorProfile)"}
    Verif -- "No (pending/rejected)" --> Gate["MentorVerificationPending"]
    Verif -- "Yes" --> Shell["ChatDrawerProvider + WorkspaceMainShell + MentorHeader"]

    Shell --> Dashboard["/mentor/dashboard (MentorDashboardView)"]
    Shell --> Jobs["/mentor/jobs (MentorJobsWorkspace)"]
    Shell --> Chat["/mentor/chat (MentorChatWorkspace)"]
    Shell --> Profile["/mentor/profile (MentorProfileEditor)"]

    MenteesRoute["/mentor/mentees"] -. "redirect" .-> Dashboard
    RequestsRoute["/mentor/requests"] -. "redirect" .-> Dashboard
    SessionsRoute["/mentor/sessions"] -. "redirect" .-> Dashboard

    Dashboard --> TabMentees["MentorMenteesView"]
    Dashboard --> TabRequests["MentorRequestsList"]
    Dashboard --> TabSessions["MentorSessionsView"]

    Dashboard --> Loader["loadMentorWorkspaceData() (mentor-workspace-data.ts)"]
    Jobs --> JobActions["src/actions/jobs.ts"]
    Chat --> ChatActions["src/actions/chat.ts + broadcast.ts"]
    Profile --> ProfileActions["src/actions/profile.ts"]

    Loader --> Mongo[("MongoDB (Mongoose)")]
    JobActions --> Mongo
    ChatActions --> Mongo
    ChatActions --> Pusher["Pusher Channels"]
    ChatActions --> Cloud["Cloudinary"]
    ProfileActions --> Mongo
    ProfileActions --> Redis["Upstash Redis Cache / Lock"]
    ProfileActions --> Cloud
    ProfileActions --> ML["FastAPI BGE Sidecar (sync.ts)"]
```

---

## Unified Route & Tab Architecture

Instead of duplicating heavy data fetching across separate pages, the portal consolidates daily mentoring workflows onto `/mentor/dashboard` while keeping dedicated routes for **Jobs**, **Chat**, and **Profile**:

- **`/mentor/dashboard`** calls `loadMentorWorkspaceData(mentorId)` once in parallel with `getOfficerBroadcastsForRecipient({ unreadOnly: true })` and hydrates **4 tabs** inside `MentorDashboardView`:
  1. `overview` — capacity summary, next upcoming session, Daily Planner, quick mentee & request cards.
  2. `mentees` — renders `MentorMenteesView` (`embedded`).
  3. `requests` — renders `MentorRequestsList`.
  4. `sessions` — renders `MentorSessionsView` (`embedded`).
- **`/mentor/mentees`**, **`/mentor/requests`**, and **`/mentor/sessions`** verify the mentor session and redirect to `/mentor/dashboard?tab=mentees|requests|sessions`.
- **Chat Drawer Shortcut:** Clicking **Chat** in `MentorHeader` (or **Message** on a mentee card) intercepts navigation when outside `/mentor/chat` and opens the global `ChatDrawerProvider` overlay instead of leaving the current page. Direct navigation to `/mentor/chat` renders the full-page `MentorChatWorkspace`.
- **Tab URL Sync:** Switching tabs inside `MentorDashboardView` updates the URL via `window.history.replaceState(null, "", ...)` and also listens for `alma:quick-action` events emitted by `QuickJumpPalette`.

---

## End-to-End Data Flow

### 1. Request Lifecycle & Capacity Guard (Invariant 1)

```mermaid
sequenceDiagram
    participant UI as MentorRequestsList / Overview
    participant SA as acceptMentorshipRequest()
    participant R as Redis Lock (acquireMentorLock)
    participant DB as MongoDB
    participant ML as FastAPI ML Sidecar

    UI->>SA: acceptMentorshipRequest(requestId)
    SA->>R: Acquire distributed lock for mentorId
    SA->>DB: Atomic check ($expr: activeMentees < maxMentees) & increment
    SA->>DB: Update MentorshipRequest -> accepted, create active Mentorship
    SA->>R: Invalidate mentor directory cache
    SA-->>ML: Best-effort syncMentorProfileToMlService(mentorId)
    SA-->>UI: Return success / error; UI decrements queue & increments activeCount
```

### 2. Profile Edit, Cache Invalidation & Discovery Sync

```mermaid
sequenceDiagram
    participant UI as MentorProfileEditor
    participant SA as updateMentorProfile()
    participant DB as MongoDB (User + MentorProfile + MentorCapacity)
    participant R as Redis Cache
    participant ML as FastAPI ML Sidecar

    UI->>SA: { jobTitle, company, headline, bio } (or availability / maxMentees)
    SA->>DB: Verify caller role + isVerified + officer lock guard
    SA->>DB: Dual-write User.mentorProfile & standalone MentorProfile (alumniprofiles)
    SA->>R: invalidateMentorDirectoryCache(institutionId)
    SA-->>ML: syncMentorProfileToMlService(userId) (non-blocking)
    SA->>UI: revalidatePath(/mentor/profile, /mentor/dashboard, /student/mentors, /profile/[id])
```

### 3. Session Scheduling & Overlap Prevention

1. Mentor opens `ScheduleSessionModal` (from Overview, Sessions tab, or `QuickJumpPalette` `mentor-schedule`).
2. Step 1 selects `"all"` (cohort) or a specific active mentee and enters a topic.
3. Step 2 uses `CircularClockPicker` (presets `15/30/45/60/90` min or custom whole minutes `15–240`).
4. Step 3 configures meeting URL and optional preparation note/file (`uploadSessionAttachmentAction` → Cloudinary).
5. `scheduleMentorshipSession` validates integer duration (`15–240`) and reserves 5-minute UTC `MentorSessionSlot` buckets using `Math.ceil(durationMinutes / 5)` to prevent double-booking even for non-multiples of 5.
6. `loadMentorWorkspaceData()` merges legacy `Session` and slot-guarded `MentorSession` records into a unified chronological list and computes `editCutoffTime` (`endTime + 1 hour`) / `canEditMaterials`.

### 4. Real-Time Messaging & Broadcasts

- **1-on-1 Chat:** Private Pusher channel `private-chat-${mentorshipId}` (authorized by `POST /api/pusher/auth`) with polling fallback (`12s` when connected, `3.5s` when disconnected). Drafts persist in `localStorage` under `alma_chat_draft_${mentorshipId}`.
- **Attachments:** Files up to `10MB` upload via `uploadChatAttachmentAction` (images compressed/optionally cropped client-side first). Downloads proxy through `GET /api/v1/chat/download`.
- **Edit/Delete Window:** Messages can be edited or soft-deleted within `CHAT_MESSAGE_EDIT_WINDOW_MINUTES` (`15` min via `src/lib/chat-governance.ts`).
- **Broadcasts & Polls:** Authenticated mentor channel `private-mentor-broadcast-${mentorId}` with visibility-aware polling fallback (`25s` connected / `10s` offline) via `src/actions/broadcast.ts`.
- **Officer Governance Inside Chat:** `MentorChatWorkspace` also hosts **Officer Announcements** (`OfficerAnnouncementsPanel`) and **Formal Grievances** (`FormalGrievancePanel`).

---

## Primary Data Models Touched

| Collection / Model | Used By | Purpose |
| :--- | :--- | :--- |
| `User` (`users`) & `MentorProfile` (`alumniprofiles`) | `layout`, `dashboard`, `profile`, `jobs` | Identity, verification flags, dual-stored `mentorProfile` fields (`jobTitle`, `company`, `headline`, `bio`, `skills`, `mentorshipAreas`, `experience`, `featuredWork`, `avatarUrl`, `bannerUrl`) |
| `StudentProfile` (`studentprofiles`) | `dashboard`, `mentees`, `requests`, `chat` | Student dossiers (major, CGPA, projects, experience, coding/social links, avatar) |
| `VerificationRequest` & `VerificationDocument` | `layout` (`MentorVerificationPending`) | Alumni ID & live-face credential review queue |
| `MentorCapacity` (`mentorcapacities`) | `dashboard`, `requests`, `profile` | `maxMentees`, `activeMentees`, `acceptingRequests`, `status`, officer/mentor `pauseSource` |
| `MentorshipRequest` & `Mentorship` | `dashboard`, `mentees`, `requests`, `chat` | Pending intros and active mentor–student pairings |
| `Session`, `MentorSession`, `MentorSessionSlot` | `dashboard`, `mentees`, `sessions` | Dual-layer session records + 5-min unique overlap buckets |
| `Action` / `MentorTask` (`actions`) | `dashboard`, `mentees` | Mentor personal tasks (`studentId` null) and mentee milestones (`addedBy: "mentor"`) |
| `Message` & `SharedNote` | `chat`, `sessions`, `mentees` | Scoped 1-on-1 messages and attached session notes/files |
| `Broadcast` (`broadcasts`) | `chat` (`MentorBroadcastFeed`) | Cohort announcements & embedded interactive polls |
| `JobPost` & `JobReferralRequest` | `jobs` | Institutional job postings (`expiresAt` TTL) & student referral applications |

---

## Server Actions & API Routes Used

### Server Actions
- [`src/actions/profile.ts`](../../src/actions/profile.ts) — `updateMentorProfile`, `updateMentorCapacity`, `updateAvatarUrl`, `updateBannerUrl`, `{add,remove}MentorSkill`, `{add,delete}Mentor{shipArea,Experience,FeaturedWork}`
- [`src/actions/mentorship.ts`](../../src/actions/mentorship.ts) — `acceptMentorshipRequest`, `declineMentorshipRequest`, `terminateMentorshipAction`, `scheduleMentorshipSession`, `updateSessionStatusAction`, `updateSessionMaterialsAction`
- [`src/actions/tasks.ts`](../../src/actions/tasks.ts) — `toggleActionCompletion`, `createTaskAction`, `updateTaskAction`, `deleteTaskAction`
- [`src/actions/jobs.ts`](../../src/actions/jobs.ts) — `getMentorJobsData`, `createJobPost`, `updateJobPost`, `toggleJobPostStatus`, `deleteJobPost`, `respondToReferralRequest`
- [`src/actions/chat.ts`](../../src/actions/chat.ts) — `fetchMessagesAction`, `sendMessageAction`, `editMessageAction`, `deleteMessageAction`, `uploadChatAttachmentAction`, `uploadSessionAttachmentAction`
- [`src/actions/broadcast.ts`](../../src/actions/broadcast.ts) — `fetchBroadcastsAction`, `createBroadcastAction`, `deleteBroadcastAction`
- [`src/actions/governance.ts`](../../src/actions/governance.ts) — `getOfficerBroadcastsForRecipient` (plus grievance actions inside `FormalGrievancePanel`)

### REST API Routes
- `POST /api/v1/auth/logout` & `GET /api/v1/auth/clear-session` — Session revocation and cookie cleanup
- `POST /api/pusher/auth` — Private chat channel authorization
- `GET /api/v1/chat/download` — Signed Cloudinary attachment download proxy
- `PATCH /api/sessions/[id]/cancel` — Cancel `MentorSession` (falls back to `updateSessionStatusAction` if non-OK, e.g. legacy `Session`)
- `GET /api/mentor/mentees` & `POST /api/sessions` — Used only by the currently unreferenced `CreateSessionModal` (see [`_components.md`](./_components.md))

---

## Core Invariants & Security Guarantees

1. **Portal Isolation (`src/proxy.ts` + `layout.tsx`):** Every page and layout checks `verifySessionUser()` and `isMentorRole()`. Wrong roles or invalid sessions redirect to `/api/v1/auth/clear-session?next=...`.
2. **Verification Gate (M1):** Unverified mentors never receive the header, chat drawer, or child routes — `layout.tsx` renders `MentorVerificationPending` exclusively.
3. **Mentor Capacity (Invariant 1):** Acceptances are guarded by `acquireMentorLock()` and atomic `$expr` checks; officer-stopped intake (`pauseSource === "officer"`) cannot be reopened by the mentor.
4. **Student Contact Privacy (Invariant 2):** Student-facing discovery, public mentor dossiers, and job feeds strip personal contact details (`email`, phone, address). Note that `MentorMenteesView` loads active mentee records via `loadMentorWorkspaceData` (paired mentors only).
