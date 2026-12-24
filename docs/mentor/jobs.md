# Mentor Job Board & Referrals (`jobs.md`)

Covers [`src/app/(app)/mentor/jobs/`](../../src/app/(app)/mentor/jobs/) (`3` files) and its backing Server Actions in [`src/actions/jobs.ts`](../../src/actions/jobs.ts).

| File | Type | Purpose |
| :--- | :--- | :--- |
| [`loading.tsx`](../../src/app/(app)/mentor/jobs/loading.tsx) | Server Component | Renders `<JobsFeedSkeleton />` |
| [`page.tsx`](../../src/app/(app)/mentor/jobs/page.tsx) | Server Component (`force-dynamic`) | Auth check, fetches mentor's postings + default company from `MentorProfile` |
| [`_components/mentor-jobs-workspace.tsx`](../../src/app/(app)/mentor/jobs/_components/mentor-jobs-workspace.tsx) | Client Component (`1,095` lines) | Posting tabs, create/edit/duplicate 3-step modal, status toggle, deletion, and referral inbox |

---

## Server Data Loading (`page.tsx`)

1. Checks `verifySessionUser()` and `isMentorRole(session.role)` (else redirects to `/api/v1/auth/clear-session?next=%2Fmentor%2Fjobs`).
2. Loads in parallel:
   - `getMentorJobsData(session.userId, institutionId)` (`src/actions/jobs.ts`) — enforces verified-mentor session, `session.userId === mentorId`, and matching `institutionId`.
   - `getCachedMentorProfile(session.userId)` — passes `profile?.company || ""` as `defaultCompany` to prefill new job forms.

---

## `MentorJobsWorkspace` (`mentor-jobs-workspace.tsx`)

### Filtering Tabs (`WorkspaceBookmarks`)
- **All postings** (`all`)
- **Active** (`active`)
- **Pending review** (`pending`) — jobs with at least one `pending` `JobReferralRequest` (highlighted when pending count `> 0`)
- **Closed** (`closed`)

### 3-Step Job Posting Modal (`MultiStepModal`)
Supports **Create**, **Edit**, and **Duplicate** modes using shared constants from [`src/lib/job-constants.ts`](../../src/lib/job-constants.ts) (`JOB_DOMAINS`, `JOB_TYPES`, `WORK_MODES`, `EXPERIENCE_LEVELS`):
1. **Role & Logistics:** Title, company (prefilled from `defaultCompany`), domain, job type, work mode, location, experience level, optional salary range.
2. **Stack & Scope:** Tech stack tags (with quick-select tags like `React`, `TypeScript`, `Python`, `AWS`, `Kubernetes`, `MongoDB`, `Go`; max `15`), job description (`≥ 20` chars), and optional requirements.
3. **Link & Referrals:** Optional `applyUrl` (`http://` or `https://`), `offersReferral` toggle, referral note, optional `referralLimit`, and expiration date (`expiresAt`, defaults to `+30` days; MongoDB TTL index `expireAfterSeconds: 0`).

### Server Actions (`src/actions/jobs.ts`)
- `createJobPost(form)` — Zod-validated (`createJobSchema`), requires verified mentor, backfills legacy `expiresAt` TTL index if missing.
- `updateJobPost(jobId, form)` — Owner & institution check.
- `toggleJobPostStatus(jobId, nextStatus)` — Switches posting between `active` and `closed`.
- `deleteJobPost(jobId)` — Removes posting (owner & institution check).
- `respondToReferralRequest(...)` — Reviews a student's `JobReferralRequest` with optional `mentorResponseNote` (expanded per job card; auto-expands the first job with pending referrals on mount). Each referral card also lets the job-posting mentor lazy-load and inspect the applicant's sanitized career profile via `getStudentCareerProfile(req.studentId)` (`src/actions/profile.ts`, cached per session in `MentorJobsWorkspace`) inside `StudentCareerProfileModal`.
