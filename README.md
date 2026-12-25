# Alma — Verified Alumni Mentorship & Career Network

<p align="center">
  <img src="public/alma-emblem.png" alt="Alma Emblem" width="120" />
</p>

<p align="center">
  Structured, privacy-shielded, capacity-guaranteed alumni mentorship for university students.
</p>

<p align="center">
  <img alt="Node.js" src="https://img.shields.io/badge/Node.js-20%2B-339933?style=flat-square&logo=node.js&logoColor=white" />
  <img alt="Next.js" src="https://img.shields.io/badge/Next.js-16.3.4-000000?style=flat-square&logo=next.js&logoColor=white" />
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5.x-3178C6?style=flat-square&logo=typescript&logoColor=white" />
  <img alt="MongoDB" src="https://img.shields.io/badge/MongoDB-7%2B-47A248?style=flat-square&logo=mongodb&logoColor=white" />
  <img alt="Python" src="https://img.shields.io/badge/Python-3.11.11-3776AB?style=flat-square&logo=python&logoColor=white" />
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg?style=flat-square" /></a>
</p>

Alma connects university students with verified alumni mentors across four role-isolated portals (**Student**, **Mentor**, **Institutional Officer**, and **System Administrator**). It replaces informal alumni outreach with atomic mentor capacity limits, privacy-shielded discovery backed by a FastAPI semantic matching sidecar, slot-guarded session scheduling, real-time Pusher messaging with Cloudinary attachments, job referrals, and institutional governance tooling.

<p align="center">
  <a href="#table-of-contents">Table of Contents</a> &middot;
  <a href="https://alumini-mentorship-and-career-network.onrender.com">Live App</a> &middot;
  <a href="docs/README.md">Documentation</a>
</p>

---

## Table of Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Architecture](#architecture)
- [Workflows](#workflows)
- [Project Structure](#project-structure)
- [Module Documentation](#module-documentation)
- [Getting Started](#getting-started)
- [Environment Variables](#environment-variables)
- [Third-Party Setup Guide](#third-party-setup-guide)
- [Commands](#commands)
- [Testing](#testing)
- [Deployment](#deployment)
- [Troubleshooting](#troubleshooting)
- [Contributing](#contributing)
- [License and Copyright](#license-and-copyright)
- [Contact / Support](#contact--support)

---

## Features

### Students (`/student/*`)
- **Career Profile & Portfolio:** Maintain major, graduation year, CGPA, bio, skills, target roles/industries, projects, experience, coding profiles, and social links.
- **Explainable Mentor Discovery:** Browse verified, institution-scoped alumni ranked by a 4-stage matching pipeline (structured profile + FastAPI `BAAI/bge-small-en-v1.5` embeddings with graceful fallback), showing fit scores, rationales, capacity, and `Connected` / `Request sent` states.
- **Throttled Introduction Requests:** Submit intro notes bounded by `MAX_PENDING_REQUESTS_PER_STUDENT` and `MAX_MENTORS_PER_STUDENT`.
- **Dashboard & Daily Planner:** Track **Next session** with top-left `<` `>` chronological navigation (15s auto-advance on hover/focus pause), 4-row scrollable **Recent guidance**, and **Tasks** (`Ongoing` / `Completed` / `Missed`) dynamically height-synced on desktop with `+20` points awarded on mentor-assigned task completion.
- **Mentorship Hub & Ratings:** Review paired mentors, shared guidance notes, upcoming/past sessions, 15-minute gated video links, and submit post-session ratings.
- **Job Feed & Referrals:** Filter alumni-posted jobs/internships and submit referral requests with fit note, resume, and portfolio URLs.
- **Real-Time Chat Drawer & Full Page:** Instant mentor switching inside the global popup chat drawer (`loadChatDrawerDataAction` preloads active threads), Pusher live messaging, Cloudinary attachments (`<= 10MB`), 15-minute edit/soft-delete window, auto-scroll to latest messages, officer notices, and formal grievances.
- **Analytics, Notifications & Quick Jump:** 12-month momentum charts, derived bell notifications (`Inbox & Notices`) with deduplicated sessions, and `Ctrl+K` / `⌘K` Quick Jump palette.

### Alumni Mentors (`/mentor/*`)
- **Credential & Live-Face Verification:** Access is gated by `mentor/layout.tsx` until an officer approves `institutional_id_proof` and webcam-only `live_face_capture`.
- **Capacity Guard & Availability (Invariant 1):** Edit `maxMentees` strictly within `Math.max(1, activeMentees)` to `MAX_MENTEES_PER_MENTOR` with atomic race protection and toast feedback; toggle intake (`open` / `stopped`) unless locked by an officer.
- **Profile Manager:** Edit position (`jobTitle`), company, headline, bio, avatar/banner, skills, mentorship areas, featured work, and career experience (sorted reverse-chronologically from `Present` to oldest across all mentor profile views).
- **Dashboard & Unified Tabs:** 4-tab workspace (`Overview`, `Mentees`, `Requests`, `Sessions`) featuring chronological **Next session** `<` `>` navigation, 4-row scrollable **Upcoming sessions** (earliest first, 24-hour `Mon Day · HH.MM`), **Daily Planner** height-synced on desktop, and inline request acceptance/decline.
- **Session Scheduling & Overlap Guard:** Create 1-on-1 or cohort sessions (`15–240` min via presets or custom whole minutes) with `MentorSessionSlot` 5-minute atomic overlap buckets, meeting link gating, and a 1-hour post-session material edit window.
- **Job Board & Referrals:** Create/edit/duplicate/close/delete postings with TTL expiry, review applicant referral requests, and inspect applicants' sanitized student career profiles directly inside `/mentor/jobs`.
- **Messaging, Broadcasts & Polls:** Real-time 1-on-1 chat (SSR-preloaded initial thread), authenticated `private-mentor-broadcast-${mentorId}` announcements & polls, office notices, grievances, notifications, and `Ctrl+K` / `⌘K` Quick Jump.

### Institutional Officers (`/officer/*`)
- **Alumni Verification Queue:** Review ID proof and live-face capture documents; approve/reject with mandatory justification logged to the audit trail.
- **Capacity & Momentum Oversight:** Inspect mentor saturation, pause/resume intake (`pauseSource: "officer"`), monitor stalled pairings (`>= 14` days inactive), and dispatch nudges.
- **Governance Hub:** Manage `OfficerBroadcast` announcements (with DB-backed `readBy` tracking), handle `Grievance` inbox items, and manage 7-day account terminations with `/account-notice` appeals.
- **Reports, Support & Security:** Export CSV programme reports, communicate with System Admins via `SupportTicket` threads, and manage officer TOTP 2FA / forced password changes.

### System Administrators (`/admin/*`)
- **Officer Lifecycle:** Provision and suspend institutional officer accounts (mandatory 2FA). *(Admin accounts are provisioned out-of-band only.)*
- **Support Escalations:** Triage officer support tickets (`private-support-${ticketId}`), toggle maintenance notices, and monitor quota configurations.
- **Health, Telemetry & Logs:** Inspect 7-service health diagnostics (`/api/admin/health`), 30-day `SystemLog` records, optional Grafana Cloud Loki forwarding, `api_latency_metrics` (`7d` TTL), and `load_test_runs` on `/admin/security`.
- **Security Controls:** Rotate TOTP/passwords on `/admin/security`.

---

## Tech Stack

| Layer | Technology | Version | Purpose |
| :--- | :--- | :--- | :--- |
| **Web Framework** | Next.js (App Router, Turbopack) | `16.3.4` | RSC, Server Actions, Route Handlers, `src/proxy.ts` portal isolation |
| **UI Library** | React / React DOM | `19.2.8` | Interactive client components, transitions, `after()` post-response tasks |
| **Language** | TypeScript | `^5` (`strict: true`) | End-to-end static typing |
| **Styling & Icons** | Tailwind CSS / Lucide React | `v4` / `^1.66.0` | Warm ivory/plum/burnt-orange palette, utility styles, icons |
| **Charts** | Recharts | `^3.10.1` | Analytics & programme visualisations |
| **Database & ODM** | MongoDB / Mongoose / `mongodb` | `7+` / `^9.11.4` / `^7.7.0` | Primary persistent store with compound/partial/TTL indexes |
| **Cache & Locking** | Upstash Redis (`@upstash/redis`) | `^1.41.0` | Distributed mentor lock, caches, rate limits (in-memory fallback + `60s` circuit breaker) |
| **Auth & Security** | Better Auth, `jose`, `bcryptjs`, `otplib` | `^1.7.14` / `^6.2.13` / `^3.0.3` / `^13.5.0` | Hybrid session: HS256 JWT (`7d`), rotating refresh family (`30d`), CSRF, TOTP 2FA |
| **Validation** | Zod | `^4.6.7` | Env validation (`src/lib/config.ts`), API bodies, selected Server Actions |
| **Realtime** | Pusher (`pusher` / `pusher-js`) | `^5.3.4` / `^8.6.0` | Authenticated private WebSocket channels with polling fallback |
| **Media & Email** | Cloudinary / Resend | `^2.11.0` / `^6.35.0` | Signed uploads/downloads (`<= 10MB` chat files) and OTP/notification emails |
| **ML Sidecar** | Python, FastAPI, `fastembed`, `onnxruntime`, SQLite | `3.11.11` / `>=0.115.0` / `0.9.1` | Local/Render `BAAI/bge-small-en-v1.5` (`384`-d) semantic mentor retrieval |
| **Observability** | Grafana Cloud Loki (optional) + MongoDB logs | — | Structured `system_logs` (`30d` TTL), `api_latency_metrics` (`7d` TTL), `onRequestError` |
| **Tooling & Package Mgr** | pnpm, ESLint, `tsx` | `10.15.1` / `^10` / `^4.23.15` | Deterministic installs, linting, TS test runner (`node:test`) |

---

## Architecture

Alma runs as a Next.js 16 App Router application backed by MongoDB, Upstash Redis, Pusher, Cloudinary, Resend, and an optional Python FastAPI ML sidecar for dense vector matching. `src/proxy.ts` enforces 4-portal isolation, while Server Actions and Route Handlers perform live DB user checks (`verifySessionUser()`) and strip personal contact fields at the server boundary.

### High-Level System Architecture

```mermaid
flowchart TD
    Students["Student Browser"] --> Proxy["src/proxy.ts"]
    Mentors["Mentor Browser"] --> Proxy
    Officers["Officer and Admin Browsers"] --> Proxy

    Proxy --> App["Next.js 16 App Router"]
    App --> Actions["Server Actions"]
    App --> API["Route Handlers"]

    Actions --> Mongo[("MongoDB 7+")]
    API --> Mongo
    Actions --> Redis["Upstash Redis"]
    Actions --> Pusher["Pusher Channels"]
    Actions --> Cloud["Cloudinary"]
    API --> Resend["Resend Email"]
    Actions --> ML["FastAPI BGE Sidecar"]
    ML --> SQLite[("SQLite WAL")]
    API -.->|optional| Loki["Grafana Cloud Loki"]
```

### Core Data Model & Relationships

```mermaid
erDiagram
    User ||--o| StudentProfile : has_student
    User ||--o| MentorProfile : has_mentor
    User ||--o| MentorCapacity : maintains
    User ||--o{ MentorshipRequest : submits_or_receives
    User ||--o{ Mentorship : participates
    User ||--o{ VerificationRequest : submits
    User ||--o{ JobPost : posts
    JobPost ||--o{ JobReferralRequest : receives
    Mentorship ||--o{ Message : exchanges
    User ||--o{ MentorSession : schedules
    MentorSession ||--o{ MentorSessionSlot : reserves
    User ||--o{ Action : tracks

    User {
        ObjectId _id PK
        string email UK
        string role
        string institutionId
        boolean isVerified
        string verificationStatus
    }
    MentorCapacity {
        ObjectId mentorId UK
        int maxMentees
        int activeMentees
        boolean acceptingRequests
        string pauseSource
    }
    Mentorship {
        ObjectId studentId FK
        ObjectId mentorId FK
        string status
        date startDate
    }
    MentorSession {
        ObjectId mentorId FK
        ObjectId_array menteeIds
        date startTime
        date endTime
        int durationMinutes
        string meetingLink
    }
    MentorSessionSlot {
        ObjectId mentorId FK
        date slot
        ObjectId sessionId FK
    }
    Message {
        ObjectId mentorshipId FK
        ObjectId senderId FK
        string content
        string fileUrl
        boolean isEdited
        boolean isDeleted
    }
    JobPost {
        ObjectId postedById FK
        string title
        boolean offersReferral
        int referralLimit
        date expiresAt
    }
    JobReferralRequest {
        ObjectId jobPostId FK
        ObjectId studentId FK
        string status
    }
    Action {
        ObjectId studentId FK
        ObjectId mentorId FK
        boolean completed
        string addedBy
        boolean pointsAwarded
    }
```

---

## Workflows

### 1. Authentication & Session Lifecycle
1. User registers via `POST /api/v1/auth/register` (alumni require `institutional_id_proof` and webcam-only `live_face_capture` when multipart-uploaded) or logs in via `POST /api/v1/auth/login` or OTP (`/api/v1/auth/send-otp` + `/api/v1/auth/login-otp`).
2. Server issues an `HttpOnly` HS256 `access_token` (`7d`), a rotating `HttpOnly` `refresh_token` (`30d`, family hashed in `authrefreshtokens`), and a double-submit `csrf_token`.
3. `src/proxy.ts` enforces portal isolation on page navigations. Background prefetch requests (`next-router-prefetch: 1` / `purpose: prefetch`) and `next-action` POSTs receive `401` JSON rather than clearing cookies with a `307` redirect.
4. `POST /api/v1/auth/refresh` rotates the refresh token family; it returns `401` without wiping a valid `access_token` if `refresh_token` is merely absent.
5. Administrators and officers with 2FA enabled verify TOTP via `/api/v1/auth/admin-verify-2fa` or `/api/v1/auth/verify-totp`.

```mermaid
sequenceDiagram
    actor User
    participant Browser
    participant API as Next.js Auth API
    participant DB as MongoDB

    User->>Browser: Submit login credentials
    Browser->>API: POST /api/v1/auth/login
    API->>DB: Verify user, password hash, suspension status
    API->>DB: Save hashed AuthRefreshToken family
    API-->>Browser: Set access_token (7d), refresh_token (30d), csrf_token
    Browser->>API: Authenticated request / Server Action
    API->>DB: verifySessionUser() live account check
```

### 2. Mentor–Mentee Connection & Capacity Guard (Invariant 1)
1. Students browse verified, same-institution mentors on `/student/mentors` (already-paired mentors display `Connected`; pending ones display `Request sent`).
2. Student submits an intro request via `requestMentorship()` / `POST /api/v1/mentorships/request` (throttled by `MAX_PENDING_REQUESTS_PER_STUDENT` and `MAX_MENTORS_PER_STUDENT`).
3. Mentor accepts via `acceptMentorshipRequest()` / `POST /api/v1/mentorships/accept`.
4. Server acquires `acquireMentorLock()` in Upstash Redis, then runs an atomic MongoDB update checking `$expr: { $lt: ["$activeMentees", "$maxMentees"] }` before creating the active `Mentorship`.
5. Mentors updating `maxMentees` on `/mentor/profile` are blocked (with toast feedback) from setting a limit below `Math.max(1, activeMentees)` or above `MAX_MENTEES_PER_MENTOR`.

```mermaid
sequenceDiagram
    actor Student
    actor Mentor
    participant Action as mentorship.ts
    participant Redis as Upstash Redis
    participant DB as MongoDB

    Student->>Action: requestMentorship(mentorId, note)
    Action->>DB: Check pending limit & create MentorshipRequest
    Mentor->>Action: acceptMentorshipRequest(requestId)
    Action->>Redis: acquireMentorLock(mentorId)
    Action->>DB: Atomic update activeMentees < maxMentees
    alt Seat available
        Action->>DB: Create active Mentorship & accept request
        Action-->>Mentor: Success
    else At capacity
        Action-->>Mentor: Rejected (capacity reached)
    end
    Action->>Redis: releaseMentorLock(mentorId)
```

### 3. Session Scheduling & Overlap Prevention
1. Mentor opens `ScheduleSessionModal`, chooses a single active mentee or `"all"` (cohort), picks a date/time and duration (`15–240` whole minutes), adds a meeting link, and optional prep note/file.
2. `scheduleMentorshipSession()` calls `checkSessionOverlap()`:
   - For **1-on-1**, checks both the mentor's and that student's calendars across `MentorSession` and `Session`.
   - For **cohort (`isAllMentees: true`)**, checks the mentor's calendar only (`menteeId: null`).
3. Server reserves discrete 5-minute UTC `MentorSessionSlot` buckets (`Math.ceil(durationMinutes / 5)` slots) guarded by a unique `{ mentorId, slot }` index so concurrent bookings cannot double-book the mentor even on standalone MongoDB.
4. Both `Session` and `MentorSession` are persisted. Mentees only receive `meetingLink` starting **15 minutes before** `startTime`.

```mermaid
sequenceDiagram
    actor Mentor
    participant Action as scheduleMentorshipSession
    participant DB as MongoDB
    actor Mentee

    Mentor->>Action: Date, time, duration (15-240), target, link
    Action->>DB: checkSessionOverlap()
    Action->>DB: insertMany MentorSessionSlot (unique mentorId + slot)
    alt Slot free
        Action->>DB: Create Session and MentorSession
        Action-->>Mentor: Scheduled
        Mentee->>DB: View session (link unmasked 15m before start)
    else Duplicate slot (E11000)
        Action->>DB: Rollback reserved slots
        Action-->>Mentor: Conflict error
    end
```

### 4. Real-Time Chat & Attachment Downloads
1. Opening the popup Chat Drawer calls `loadChatDrawerDataAction()` once, preloading the mentor's initial thread or **all** active student threads in parallel (with a `15s` client cache).
2. Attachments (`<= 10MB`; images compressed/optionally cropped client-side) upload via `uploadChatAttachmentAction()` to Cloudinary.
3. `sendMessageAction()` persists the `Message` to **MongoDB first**, then triggers `private-chat-${mentorshipId}` via Pusher inside Next.js `after()`.
4. Private channels (`private-chat-*`, `private-mentor-broadcast-*`, `private-support-*`, `private-admin-ops`) authenticate via `POST /api/pusher/auth` with rate limiting and live DB user verification.
5. Offline users always recover missed messages from MongoDB on open (and via visibility-aware fallback polling when temporarily disconnected). Downloads proxy through `GET /api/v1/chat/download`.
6. Text messages can be edited or soft-deleted within `NEXT_PUBLIC_CHAT_MESSAGE_EDIT_WINDOW_MINUTES` (default `15` min).

```mermaid
sequenceDiagram
    actor Sender
    participant Action as chat.ts
    participant Cloud as Cloudinary
    participant DB as MongoDB
    participant Pusher
    actor Receiver

    Sender->>Action: uploadChatAttachmentAction(file)
    Action->>Cloud: Signed upload (max 10MB)
    Cloud-->>Action: secure_url
    Sender->>Action: sendMessageAction(mentorshipId, text, file)
    Action->>DB: Message.create(...)
    Action-->>Sender: Authoritative message saved
    Action->>Pusher: after() trigger private-chat-{id}
    Pusher-->>Receiver: Instant event (if online)
    Receiver->>DB: Fallback load / reconnect sync (if offline)
```

### 5. Job Referral Review & Applicant Profile Preview
1. Mentors create/manage postings on `/mentor/jobs` (`JobPost` with `expiresAt` TTL index).
2. Students submit `JobReferralRequest` entries on `/student/jobs`.
3. Clicking **View profile** (or the applicant avatar/name) calls `getStudentCareerProfile(req.studentId)`, which authorizes verified mentors who own a `JobPost` containing a referral from that student (same institution, Invariant 2 contact stripping), lazy-loads once, caches in `profileCacheRef`, and renders `StudentCareerProfileModal`.

### 6. Derived Bell Notifications (`Inbox & Notices`)
- There is **no `Notification` DB collection**. `getNavNotificationsAction()` builds the feed live from pending requests, upcoming `MentorSession` + `Session` rows (deduplicated by `${meetingLink}::${Math.round(startMs / 60_000)}`), mentor-assigned incomplete `Action` items, pending referrals, active pairings, and `OfficerBroadcast` notices.
- Officer announcement read status persists in MongoDB (`OfficerBroadcast.readBy`); all other read states persist per browser in `localStorage` (`alma_seen_notifications_mentor` / `alma_seen_notifications_student`, capped at `60` IDs).

---

## Project Structure

```text
├── .env.example                 # Sanitized env template (copied to .env / .env.local)
├── AGENTS.md                    # Living architecture & change log reference
├── CLAUDE.md                    # Imports @AGENTS.md
├── LICENSE                      # MIT License (Copyright 2026 Ayush22)
├── next.config.ts               # Turbopack, image hosts, allowedOrigins, redirects
├── package.json                 # Dependencies and scripts (pnpm)
├── render.yaml                  # Render Blueprint for Python ML sidecar
├── vercel.json                  # Vercel config (ignoreCommand -> vercel-ignore-build.sh)
├── backend/                     # FastAPI + fastembed BAAI/bge-small-en-v1.5 sidecar
│   ├── requirements.txt         # Python dependencies
│   ├── README.md                # ML sidecar documentation
│   ├── app/
│   │   ├── config.py            # Settings from ALMA_* env vars
│   │   ├── main.py              # FastAPI entrypoint & lifespan
│   │   ├── database/db.py       # SQLite WAL profile + vector store
│   │   ├── models/profile.py    # Pydantic v2 schemas
│   │   ├── routes/mentor_routes.py  # /api/{health,model-info,mentors/*,embeddings/*}
│   │   ├── services/            # embedding_service.py, recommendation_service.py
│   │   └── utils/               # profile_formatter.py, query_parser.py, taxonomy.py
│   ├── scripts/                 # download_model.py, evaluate_recommendations.py, migrate_sqlite.py
│   └── tests/                   # 3 pytest suites
├── docs/                        # 16 architecture/spec docs + docs/mentor/ (10 files)
├── public/                      # Static logos, emblems, favicons, mentor avatars
├── scripts/
│   ├── dev.mjs                  # Starts Next.js + optional local FastAPI ML sidecar
│   ├── loadtest.mjs             # CLI HTTP load benchmark (writes to load_test_runs)
│   └── vercel-ignore-build.sh   # Skips Vercel build on backend-only commits
├── tests/                       # 6 TypeScript tests (tsx --test node:test + 2 E2E scripts)
└── src/
    ├── proxy.ts                 # Next.js 16 portal isolation & cookie/prefetch guard
    ├── instrumentation.ts       # onRequestError -> api-error-logging
    ├── actions/                 # 14 "use server" modules
    ├── components/
    │   ├── marketing/           # Landing navbar, footer, showcase, shells
    │   └── shared/              # Chat drawer/viewport, Quick Jump, NavNotifications, modals
    ├── lib/
    │   ├── models/              # 18 Mongoose schema files + index.ts
    │   ├── recommendation/      # 4-stage matching client, sync & circuit breaker
    │   ├── utils/               # scheduling, session-time, tasks, profile-view, analytics, etc.
    │   └── *.ts                 # db, auth, app-tokens, config, dal, redis, pusher-*, cloudinary, email, loki-logger
    └── app/
        ├── (marketing)/         # /, /features, /how-it-works, /community, /resources, etc.
        ├── (auth)/              # /login, /register (+ LiveFaceCapture)
        ├── (app)/               # Authenticated shell: /dashboard, /profile/[id], /student/*, /mentor/*, /officer/*, /admin/*
        ├── account-notice/      # 7-day termination notice + one-time appeal
        └── api/                 # 25 Route Handlers
```

---

## Module Documentation

| Module | Purpose | Key Files | Models |
| :--- | :--- | :--- | :--- |
| **Auth & Isolation** | Hybrid JWT + rotating refresh family, OTP, TOTP 2FA, CSRF, 4-portal routing | `src/proxy.ts`, `src/lib/{auth,app-tokens,token-verify,auth-security,authorization}.ts` | `User`, `AuthRefreshToken`, `AuthRateLimit`, `AuthEmailOtp` |
| **Profiles & Verification** | Student dossiers, mentor editor/capacity bounds, ID + live-face review | `src/actions/profile.ts`, `src/actions/officer.ts`, `src/lib/utils/profile-view.ts` | `User`, `StudentProfile`, `MentorProfile`, `VerificationDocument`, `VerificationRequest`, `ExpertiseTag` |
| **Discovery & Matching** | 4-stage pipeline calling FastAPI BGE sidecar with structured fallback | `src/lib/recommendation/*`, `src/lib/utils/matching.ts`, `backend/app/*` | `MentorshipGoalRequest`, `RecommendationSnapshot`, `MentorCapacity` |
| **Mentorships & Sessions** | Throttled requests, atomic acceptance, 5-min overlap-guarded scheduling | `src/actions/mentorship.ts`, `src/lib/{session-service,utils/scheduling}.ts` | `MentorshipRequest`, `Mentorship`, `MentorCapacity`, `Session`, `MentorSession`, `MentorSessionSlot`, `AvailabilityWindow` |
| **Tasks & Feedback** | Daily Planner ledgers, `+20` pts on mentor tasks, post-session ratings | `src/actions/tasks.ts`, `src/actions/feedback.ts`, `src/lib/utils/tasks.ts` | `Goal`, `Action`, `CareerGoal`, `Feedback` |
| **Chat, Broadcasts & Notices** | Drawer + full-page chat, Cloudinary files, polls, derived bell feed | `src/actions/{chat,broadcast,notifications}.ts`, `src/components/shared/{chat-drawer,chat-thread-viewport,nav-notifications}.tsx` | `Message`, `SharedNote`, `Broadcast`, `OfficerBroadcast` |
| **Jobs & Referrals** | TTL job board, referral pipeline, sanitized applicant profile preview | `src/actions/jobs.ts`, `src/actions/profile.ts`, `src/app/(app)/{mentor,student}/jobs/*` | `JobPost`, `JobReferralRequest` |
| **Governance & Admin Ops** | Grievances, 7-day terminations, officer lifecycle, health, logs, latency | `src/actions/{governance,admin,admin-performance,admin-support,admin-telemetry}.ts` | `Grievance`, `AuditEntry`, `SupportTicket`, `SupportMessage`, `SystemAlert`, `SystemLog`, `PlatformSetting`, `EmailDispatchLog`, `ApiLatencyMetric`, `LoadTestRun` |

For detailed per-route mentor guides, see [`docs/mentor/README.md`](docs/mentor/README.md).

### API Reference

<details>
<summary><strong>Expand all 25 Next.js Route Handlers</strong></summary>

| Method | Endpoint | Auth / Role | Description |
| :--- | :--- | :--- | :--- |
| `GET`, `POST` | `/api/auth/[...all]` | Public / Auth | Better Auth catch-all handler |
| `POST` | `/api/v1/auth/register` | Public | Register student or alumni account (multipart face-capture for alumni) |
| `POST` | `/api/v1/auth/login` | Public | Email/password sign-in; sets auth cookies |
| `POST` | `/api/v1/auth/send-otp` | Public | Send OTP code via Resend |
| `POST` | `/api/v1/auth/login-otp` | Public | Authenticate using OTP |
| `POST` | `/api/v1/auth/verify-otp` | Public | Verify OTP code |
| `POST` | `/api/v1/auth/verify-email` | Public | Verify account email |
| `POST` | `/api/v1/auth/reset-password` | Public | Reset password with verified token |
| `POST` | `/api/v1/auth/verify-totp` | Authenticated | Verify TOTP 2FA token |
| `POST` | `/api/v1/auth/admin-verify-2fa` | Admin / Officer | Complete 2FA sign-in challenge |
| `POST` | `/api/v1/auth/session` | Authenticated | Check/validate active session |
| `POST` | `/api/v1/auth/refresh` | Refresh cookie | Rotate refresh token family & reissue JWT |
| `GET`, `POST` | `/api/v1/auth/logout` | Authenticated | Revoke refresh family & clear cookies |
| `GET` | `/api/v1/auth/clear-session` | Public | Clear cookies and redirect cleanly |
| `GET` | `/api/v1/me` | Authenticated | Current user profile & CSRF cookie issuance |
| `GET` | `/api/v1/mentors/discovery` | Student | Discover verified alumni mentors |
| `GET`, `POST` | `/api/v1/mentorships/recommendations` | Student | Fetch or compute ranked recommendations |
| `POST` | `/api/v1/mentorships/request` | Student | Submit throttled mentorship intro request |
| `POST` | `/api/v1/mentorships/accept` | Mentor | Atomically accept request under capacity lock |
| `GET` | `/api/v1/chat/download` | Authorized user | Signed proxy download for chat/session attachments |
| `POST` | `/api/pusher/auth` | Authenticated | Authorize private Pusher channels (rate-limited) |
| `GET` | `/api/mentor/mentees` | Mentor | Active mentees lookup |
| `GET`, `POST` | `/api/sessions` | Mentor / Mentee | List or create `MentorSession` with slot lock |
| `PATCH` | `/api/sessions/[id]/cancel` | Mentor / Mentee | Cancel session and free `MentorSessionSlot` rows |
| `GET` | `/api/admin/health` | Admin | Probe 7 upstream/runtime dependencies |

</details>

---

## Getting Started

### Prerequisites
- **Node.js** `20+` (`TODO: confirm` exact supported range — no `engines` field or `.nvmrc` exists)
- **pnpm** `10.15.1` (`corepack enable` or `npm install -g pnpm`)
- **MongoDB** `7+` (local standalone instance or MongoDB Atlas)
- **Optional for local ML sidecar:** Python `3.11+` with `backend/.venv` containing `uvicorn` and `fastembed`
- Accounts for Cloudinary, Pusher, Resend, and Upstash Redis (Upstash falls back to in-memory locally, though recommended for parity)

### Step-by-Step Setup

1. **Clone the repository:**
   ```bash
   git clone https://github.com/ayuush224/Alumini-Mentorship-and-Career-Network.git
   cd Alumini-Mentorship-and-Career-Network
   ```

2. **Install dependencies:**
   ```bash
   pnpm install
   ```

3. **Create your environment file:**
   ```bash
   cp .env.example .env.local
   ```
   Fill in your MongoDB, auth secret, capacity thresholds, Cloudinary, Pusher, Resend, and Upstash credentials.

4. **Start MongoDB** (local daemon or verify your MongoDB Atlas URI is reachable).

5. **Run the app:**
   ```bash
   pnpm dev
   ```
   `scripts/dev.mjs` checks `http://127.0.0.1:8000/api/health`; if `backend/.venv` is installed with `uvicorn` and `fastembed`, it starts the FastAPI ML sidecar automatically alongside Next.js. Otherwise run Next.js alone with `pnpm dev:next`.

6. **Optional — set up the Python ML sidecar locally:**
   ```bash
   cd backend
   python -m venv .venv
   # Windows PowerShell: .\.venv\Scripts\Activate.ps1
   # macOS/Linux: source .venv/bin/activate
   pip install -r requirements.txt
   python scripts/download_model.py
   ```

### Local Database Note
Alma works on a **standalone local MongoDB** (no replica set required): `startSafeTransaction()` degrades cleanly when transactions are unavailable, mentor capacity uses single-document atomic `$expr` updates, and session overlap locking uses unique `MentorSessionSlot` documents.

### Verify It Works
1. Open [http://localhost:3000](http://localhost:3000) — you should see the Alma landing page.
2. Open [http://localhost:3000/register](http://localhost:3000/register) to create a student account (redirects to `/student/dashboard`).
3. If the ML sidecar is running, verify [http://127.0.0.1:8000/api/health](http://127.0.0.1:8000/api/health).

---

## Environment Variables

### Reference Table

| Variable | Required | Browser | Description | Example Placeholder |
| :--- | :--- | :--- | :--- | :--- |
| `MONGODB_URI` | **Yes** | No | MongoDB connection URI | `mongodb://127.0.0.1:27017/alumni_network` |
| `MONGODB_DB` | No | No | MongoDB database name override | `alumni_network` |
| `MONGODB_SERVER_SELECTION_TIMEOUT_MS` | No | No | Mongoose selection timeout (ms, default `12000`) | `12000` |
| `BETTER_AUTH_SECRET` | **Yes** (prod) | No | Random secret (`>= 32` chars) for signing tokens | `your_long_random_secret_min_32_chars` |
| `BETTER_AUTH_URL` | No | No | Local/auth base URL (default `http://localhost:3000`) | `http://localhost:3000` |
| `PRODUCTION_APP_URL` | No | No | Deployed origin for trusted hosts & email links | `https://your-app.example.com` |
| `AUTH_TRUSTED_ORIGINS` | No | No | Comma-separated allowed origins | `http://localhost:3000` |
| `NEXT_PUBLIC_APP_URL` / `APP_URL` | No | Yes / No | Optional app URL fallback aliases | `http://localhost:3000` |
| `DEFAULT_USER_ROLE` | No | No | Default Better Auth user role | `student` |
| `MAX_MENTEES_PER_MENTOR` | **Yes** (fatal) | No | Global max active mentees per mentor (positive int) | `50` |
| `MAX_MENTORS_PER_STUDENT` | **Yes** (fatal) | No | Global max active mentors per student (positive int) | `5` |
| `MAX_PENDING_REQUESTS_PER_STUDENT` | **Yes** (fatal) | No | Global max pending outgoing requests (positive int) | `5` |
| `RESEND_API_KEY` | Yes (email) | No | Resend API key for OTP & notification emails | `re_your_resend_api_key` |
| `RESEND_FROM_EMAIL` | No | No | Sender address for outgoing emails | `onboarding@resend.dev` |
| `CLOUDINARY_CLOUD_NAME` | Yes (media) | No | Cloudinary cloud name | `your_cloudinary_cloud_name` |
| `CLOUDINARY_API_KEY` | Yes (media) | No | Cloudinary API key | `your_cloudinary_api_key` |
| `CLOUDINARY_API_SECRET` | Yes (media) | No | Cloudinary API secret | `your_cloudinary_api_secret` |
| `CLOUDINARY_URL` | No | No | Optional combined Cloudinary URI | `cloudinary://key:secret@cloud_name` |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Yes (media) | **Yes** | Client-side Cloudinary cloud name | `your_cloudinary_cloud_name` |
| `PUSHER_APP_ID` | Yes (chat) | No | Pusher server app ID | `your_pusher_app_id` |
| `PUSHER_KEY` | Yes (chat) | No | Pusher server key | `your_pusher_key` |
| `PUSHER_SECRET` | Yes (chat) | No | Pusher server secret | `your_pusher_secret` |
| `PUSHER_CLUSTER` | No | No | Pusher server cluster | `mt1` |
| `NEXT_PUBLIC_PUSHER_KEY` | Yes (chat) | **Yes** | Pusher browser client key | `your_pusher_key` |
| `NEXT_PUBLIC_PUSHER_CLUSTER` | Yes (chat) | **Yes** | Pusher browser client cluster | `mt1` |
| `NEXT_PUBLIC_CHAT_MESSAGE_EDIT_WINDOW_MINUTES` | No | **Yes** | Minutes allowed to edit/delete sent messages (`15`) | `15` |
| `UPSTASH_REDIS_REST_URL` | Recommended | No | Upstash REST endpoint (falls back in-memory) | `https://your-instance.upstash.io` |
| `UPSTASH_REDIS_REST_TOKEN` | Recommended | No | Upstash REST token | `your_upstash_rest_token` |
| `REDIS_NETWORK_TIMEOUT_MS` | No | No | Redis request timeout in ms (default `1200`) | `1200` |
| `REDIS_OTP_TTL_SECONDS` | No | No | OTP TTL in seconds (default `600`) | `600` |
| `AUTH_RATE_LIMIT_WINDOW_SECONDS` | No | No | Auth rate-limit window (default `120`) | `120` |
| `AUTH_RATE_LIMIT_MAX_ATTEMPTS` | No | No | Max attempts per window (default `5`) | `5` |
| `REDIS_MENTORS_CACHE_TTL_SECONDS` | No | No | Mentor directory cache TTL (default `600`) | `600` |
| `REDIS_OFFICER_DASHBOARD_CACHE_TTL_SECONDS` | No | No | Officer dashboard cache TTL (default `180`) | `180` |
| `REDIS_STUDENT_ANALYTICS_CACHE_TTL_SECONDS` | No | No | Student analytics cache TTL (default `900`) | `900` |
| `REDIS_MENTOR_LOCK_TTL_SECONDS` | No | No | Mentor lock TTL (default `2`) | `2` |
| `REDIS_MENTOR_LOCK_RETRY_COUNT` | No | No | Mentor lock retries (default `3`) | `3` |
| `REDIS_MENTOR_LOCK_RETRY_DELAY_MS` | No | No | Delay between lock retries in ms (default `150`) | `150` |
| `ALMA_ML_SERVICE_URL` / `ML_SERVICE_URL` | No | No | FastAPI ML sidecar URL override | `http://127.0.0.1:8000` |
| `ALMA_ML_INTERNAL_SECRET` | Prod (ML) | No | Shared `X-Alma-Internal-Secret` header | `your_shared_internal_secret` |
| `ALMA_ML_REQUIRE_AUTH` | No | No | Force fail-closed secret auth on ML sidecar | `false` |
| `ALMA_ML_SEARCH_TIMEOUT_MS` | No | No | ML search timeout in ms (default `2500`) | `2500` |
| `ALMA_ML_SYNC_TIMEOUT_MS` | No | No | ML sync timeout in ms (default `5000`) | `5000` |
| `ALMA_ML_CIRCUIT_RESET_MS` | No | No | ML circuit breaker reset ms (default `20000`) | `20000` |
| `ALMA_EMBEDDING_MODEL` | No | No | FastEmbed model ID (`backend/app/config.py`) | `BAAI/bge-small-en-v1.5` |
| `ALMA_EMBEDDING_MODEL_VERSION` | No | No | Model version tag | `bge-small-en-v1.5-onnx-q` |
| `ALMA_MODEL_CACHE_DIR` | No | No | Local ONNX cache path | `backend/models_cache` |
| `ALMA_SQLITE_DB_PATH` | No | No | SQLite vector store path | `backend/data/alma_profiles.db` |
| `ALMA_ALLOW_MODEL_DOWNLOAD` | No | No | Download ONNX weights on ML startup (`true`/`false`) | `false` |
| `ALMA_EMBEDDING_CACHE_MAX_SIZE` | No | No | In-process LRU cache size (default `2048`) | `2048` |
| `ALMA_ONNX_THREADS` | No | No | Optional ONNX thread limit | *(empty)* |
| `ALMA_CORS_ORIGINS` | No | No | Comma-separated CORS origins for FastAPI | `http://localhost:3000` |
| `GRAFANA_LOKI_URL` | No | No | Optional Grafana Cloud Loki endpoint | `https://logs-prod-006.grafana.net` |
| `GRAFANA_LOKI_USER` | No | No | Optional Grafana Cloud Loki user ID | `your_grafana_loki_user_id` |
| `GRAFANA_LOKI_API_KEY` | No | No | Optional Grafana Cloud Loki write token | `glc_your_grafana_cloud_access_policy_token` |
| `ATLAS_PUBLIC_KEY` | No | No | Optional Admin Atlas quota telemetry public key | `your_atlas_public_key` |
| `ATLAS_PRIVATE_KEY` | No | No | Optional Admin Atlas quota telemetry private key | `your_atlas_private_key` |
| `MONGODB_ATLAS_GROUP_ID` | No | No | Optional Admin Atlas project group ID | `your_mongodb_atlas_project_group_id` |
| `RENDER_API_KEY` | No | No | Optional Admin Render telemetry API key | `your_render_api_key` |
| `RENDER_SERVICE_ID` | No | No | Optional Admin Render telemetry service ID | `your_render_service_id` |

*(Platform-injected runtime variables also read safely: `NODE_ENV`, `NEXT_RUNTIME`, `VERCEL`, `RENDER`, `RENDER_SERVICE_NAME`, `RENDER_INSTANCE_ID`, `RENDER_GIT_COMMIT`, `RENDER_EXTERNAL_URL`. Note: `NEXT_PUBLIC_CLOUDINARY_PRESET` and `NEXT_PUBLIC_CLOUDINARY_BANNER_PRESET` exist in `.env.example` as legacy entries and are not referenced by `src/` — `TODO: confirm` if they can be removed.)*

<details>
<summary><strong>Full <code>.env.example</code> Template</strong></summary>

```env
# Copy to .env or .env.local and fill in real values (never commit real secrets)
BETTER_AUTH_URL=http://localhost:3000
PRODUCTION_APP_URL=https://alumini-mentorship-and-career-network.onrender.com
BETTER_AUTH_SECRET=your_long_random_secret_here_min_32_characters
MONGODB_URI=mongodb://127.0.0.1:27017/alumni_network
MONGODB_DB=alumni_network
AUTH_TRUSTED_ORIGINS=http://localhost:3000,https://alumini-mentorship-and-career-network.onrender.com
DEFAULT_USER_ROLE=student

MAX_MENTEES_PER_MENTOR=50
MAX_MENTORS_PER_STUDENT=5
MAX_PENDING_REQUESTS_PER_STUDENT=5

RESEND_API_KEY=re_your_resend_api_key_here
RESEND_FROM_EMAIL=onboarding@resend.dev

NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret
CLOUDINARY_URL=cloudinary://your_api_key:your_api_secret@your_cloud_name

PUSHER_APP_ID=your_pusher_app_id
PUSHER_KEY=your_pusher_app_key
PUSHER_SECRET=your_pusher_app_secret
PUSHER_CLUSTER=mt1
NEXT_PUBLIC_PUSHER_KEY=your_pusher_app_key
NEXT_PUBLIC_PUSHER_CLUSTER=mt1

UPSTASH_REDIS_REST_URL=https://your-upstash-instance.upstash.io
UPSTASH_REDIS_REST_TOKEN=your_upstash_rest_token_here
REDIS_OTP_TTL_SECONDS=600
AUTH_RATE_LIMIT_WINDOW_SECONDS=120
AUTH_RATE_LIMIT_MAX_ATTEMPTS=5
REDIS_MENTORS_CACHE_TTL_SECONDS=600
REDIS_OFFICER_DASHBOARD_CACHE_TTL_SECONDS=180
REDIS_STUDENT_ANALYTICS_CACHE_TTL_SECONDS=900
REDIS_MENTOR_LOCK_TTL_SECONDS=2
REDIS_MENTOR_LOCK_RETRY_COUNT=3
REDIS_MENTOR_LOCK_RETRY_DELAY_MS=150

NEXT_PUBLIC_CHAT_MESSAGE_EDIT_WINDOW_MINUTES=15

ALMA_ML_SERVICE_URL=http://127.0.0.1:8000
ALMA_ML_INTERNAL_SECRET=

GRAFANA_LOKI_URL=https://logs-prod-006.grafana.net
GRAFANA_LOKI_USER=your_grafana_loki_user_id
GRAFANA_LOKI_API_KEY=glc_your_grafana_cloud_access_policy_token

# Additional optional tuning, ML sidecar & admin telemetry
NEXT_PUBLIC_APP_URL=http://localhost:3000
APP_URL=http://localhost:3000
ML_SERVICE_URL=http://127.0.0.1:8000

MONGODB_SERVER_SELECTION_TIMEOUT_MS=12000
REDIS_NETWORK_TIMEOUT_MS=1200
ALMA_ML_SEARCH_TIMEOUT_MS=2500
ALMA_ML_SYNC_TIMEOUT_MS=5000
ALMA_ML_CIRCUIT_RESET_MS=20000

ALMA_ML_REQUIRE_AUTH=false
ALMA_EMBEDDING_MODEL=BAAI/bge-small-en-v1.5
ALMA_EMBEDDING_MODEL_VERSION=bge-small-en-v1.5-onnx-q
ALMA_MODEL_CACHE_DIR=backend/models_cache
ALMA_SQLITE_DB_PATH=backend/data/alma_profiles.db
ALMA_ALLOW_MODEL_DOWNLOAD=false
ALMA_EMBEDDING_CACHE_MAX_SIZE=2048
ALMA_ONNX_THREADS=
ALMA_CORS_ORIGINS=http://localhost:3000,http://127.0.0.1:3000

ATLAS_PUBLIC_KEY=your_mongodb_atlas_public_key
ATLAS_PRIVATE_KEY=your_mongodb_atlas_private_key
MONGODB_ATLAS_GROUP_ID=your_mongodb_atlas_project_group_id
RENDER_API_KEY=your_render_api_key
RENDER_SERVICE_ID=your_render_service_id
```

</details>

---

## Third-Party Setup Guide

- **Cloudinary:** Create a free account at [cloudinary.com](https://cloudinary.com), copy Cloud Name / API Key / API Secret from the Dashboard, and enable **Settings -> Security -> Allow delivery of PDF and ZIP files** so PDF resumes/attachments download cleanly.
- **Pusher Channels:** Create a Channels app at [pusher.com](https://pusher.com), copy App ID, Key, Secret, and Cluster from **App Keys**. All private channels authenticate via `/api/pusher/auth`.
- **Upstash Redis:** Create a regional serverless Redis database at [upstash.com](https://upstash.com) and copy `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.
- **Resend:** Create an API key at [resend.com](https://resend.com). Use `onboarding@resend.dev` in development; verify a custom domain for production.
- **Grafana Cloud Loki (optional):** Create a Loki logs access policy token with write scope and set `GRAFANA_LOKI_URL`, `GRAFANA_LOKI_USER`, and `GRAFANA_LOKI_API_KEY`.

---

## Commands

| Category | Command | What It Does |
| :--- | :--- | :--- |
| **Development** | `pnpm dev` | Runs `node scripts/dev.mjs` (Next.js + local FastAPI sidecar if `backend/.venv` is ready) |
| **Development** | `pnpm dev:next` | Runs `next dev` without starting the Python ML sidecar |
| **Development** | `pnpm dev:ml` | Runs only the FastAPI ML sidecar (`node scripts/dev.mjs --ml-only`) |
| **Build** | `pnpm build` | Compiles production Next.js build (`next build`) |
| **Start** | `pnpm start` | Serves the compiled production build (`next start`) |
| **Lint** | `pnpm lint` | Runs ESLint across the repository |
| **Test** | `pnpm test` | Runs `tsx --test tests/*.test.ts` (all 6 TypeScript test suites) |
| **Benchmark** | `pnpm loadtest` | Runs `node scripts/loadtest.mjs` HTTP load benchmark |

### Production Run Sequence

```bash
pnpm install --frozen-lockfile
pnpm build
pnpm start
```

---

## Testing

### TypeScript Tests (`tests/`, 6 files)
Run all TypeScript suites via Node's built-in test runner (`tsx --test`):

```bash
pnpm test
```

Suites included:
- `tests/auth-api-logging.test.ts` — `recordAuthEvent`, secret redaction, `withApiErrorLogging`
- `tests/loki-logger.test.ts` — Loki push, Basic auth, retry/`429`, queue cap, redaction
- `tests/ml-health.test.ts` — ML URL precedence, Render production fallback, health errors
- `tests/session_time.test.ts` — `isSessionUpcoming`, `parseSessionInterval`, `formatRelativeTaskDate`
- `tests/recommendation_engine.test.ts` — taxonomy, embedding, filters, ranking, MMR, E2E
- `tests/e2e_recommendation.test.ts` — end-to-end `recommendMentors` & `matchMentors`

### Python ML Sidecar Tests (`backend/tests/`, 3 files)
Requires `pytest` and `httpx` installed inside `backend/.venv` (not listed in `backend/requirements.txt`):

```bash
cd backend
pytest
```

Covers `test_embedding_unit.py`, `test_recommendation_unit.py`, and `test_integration_bge.py`.

---

## Deployment

- **Next.js App (`vercel.json`):** Configured for Vercel from the repository root (`scripts/vercel-ignore-build.sh` skips builds when only `backend/**` or `render.yaml` change). `next.config.ts` also allows Server Actions from `alumini-mentorship-and-career-network.onrender.com` and hosts from `PRODUCTION_APP_URL`, `BETTER_AUTH_URL`, and `AUTH_TRUSTED_ORIGINS`.
- **FastAPI ML Sidecar (`render.yaml`):** Render Blueprint (`alma-ml-recommendations`, `runtime: python`, `plan: free`, `region: singapore`, `branch: main`, `rootDir: backend`, `buildCommand: pip install -r requirements.txt && python scripts/download_model.py`, health `/api/health`).
- Set identical `ALMA_ML_INTERNAL_SECRET` values on both the Next.js host and Render ML service (auth is fail-closed when `RENDER=true` or `ALMA_ML_REQUIRE_AUTH=true`).
- Render Free instances sleep after inactivity (~1 min cold start); during wake-up, Alma falls back cleanly to structured skill/profile matching.

---

## Troubleshooting

| Problem | Likely Cause | Fix |
| :--- | :--- | :--- |
| Fatal config error on startup | Missing/invalid `MAX_MENTEES_PER_MENTOR`, `MAX_MENTORS_PER_STUDENT`, or `MAX_PENDING_REQUESTS_PER_STUDENT` | Set all three to positive integers in `.env.local` / `.env` |
| `MongooseServerSelectionError` / refused connection | MongoDB not running or unreachable URI | Start local `mongod` or verify `MONGODB_URI` & Atlas IP allowlist |
| `UPSTASH_REDIS_REST_*` warnings / degraded mode | Redis credentials missing or unreachable | Add Upstash credentials; app falls back in-memory (`60s` circuit breaker) |
| Cloudinary PDF preview/download blocked | Security toggle disabled in Cloudinary | Enable **Settings -> Security -> Allow delivery of PDF and ZIP files** |
| ML sidecar returns `502` or unavailable | Render free-tier cold start or local sidecar not started | Wait ~1 min on Render or run `pnpm dev` / `pnpm dev:ml` locally |
| Mentor capacity edit rejected with toast | Value `< activeMentees` or `> MAX_MENTEES_PER_MENTOR` | Enter a whole number between `Math.max(1, activeMentees)` and the configured max |
| Chat message edit fails | Past 15-min edit window or attachment message | Text messages are editable only within `NEXT_PUBLIC_CHAT_MESSAGE_EDIT_WINDOW_MINUTES` |
| `pnpm` fails with `EPERM` on Windows sandbox | Temp file or `.npmrc` permission restriction | Re-run outside restricted shell or invoke `node_modules/.bin` directly |

---

## Contributing

1. Fork the repository and create a feature branch.
2. Keep changes focused and update `AGENTS.md` (and affected files in `docs/`) when changing architecture, schemas, env vars, or user-facing behavior.
3. Run verification before opening a PR:
   ```bash
   pnpm lint
   pnpm test
   pnpm build
   ```
4. Commit with a clear, summarized description (no `feat:` / `fix:` / `update:` prefixes per repository convention) and open a pull request.

---

## License and Copyright

This project is licensed under the **MIT License** — see [LICENSE](LICENSE) for full details.

Copyright (c) 2026 Ayush22. All rights reserved.

### Acknowledgements
Next.js, React, TypeScript, Tailwind CSS, MongoDB, Mongoose, Better Auth, Upstash Redis, Pusher, Cloudinary, Resend, Recharts, Lucide Icons, FastAPI, FastEmbed (`BAAI/bge-small-en-v1.5`), ONNX Runtime, and Grafana Cloud Loki.

---

## Contact / Support

- **Maintainer:** Ayush22 ([GitHub](https://github.com/ayuush224))
- **Email:** [ayushkumar05827@gmail.com](mailto:ayushkumar05827@gmail.com)
- **Repository:** [https://github.com/ayuush224/Alumini-Mentorship-and-Career-Network](https://github.com/ayuush224/Alumini-Mentorship-and-Career-Network)
