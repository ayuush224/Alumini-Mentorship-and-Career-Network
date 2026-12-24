# Mentor Profile Manager (`profile.md`)

Covers [`src/app/(app)/mentor/profile/`](../../src/app/(app)/mentor/profile/) (`3` files) and its backing mutations in [`src/actions/profile.ts`](../../src/actions/profile.ts).

| File | Type | Purpose |
| :--- | :--- | :--- |
| [`loading.tsx`](../../src/app/(app)/mentor/profile/loading.tsx) | Server Component | Renders `<StudentProfileSkeleton />` (shared profile layout skeleton) |
| [`page.tsx`](../../src/app/(app)/mentor/profile/page.tsx) | Server Component | Loads `User`, standalone `MentorProfile`, `MentorCapacity`, rating summary, and impact stats |
| [`_components/mentor-profile-editor.tsx`](../../src/app/(app)/mentor/profile/_components/mentor-profile-editor.tsx) | Client Component (`1,336` lines) | Full self-service editor for hero identity, availability, capacity, career history, skills, areas, and featured work |

---

## Server Data Loading (`page.tsx`)

1. Checks `verifySessionUser()` and `isMentorRole(session.role)` (else redirects to `/api/v1/auth/clear-session?next=%2Fmentor%2Fprofile`).
2. Loads in parallel: `MentorProfile.findOne({ userId })`, `MentorCapacity.findOne({ mentorId })`, and `getMentorRatingSummary(userId)`, then fetches `getMentorImpactStats(userId, activeMentees)`.
3. Prefers standalone `MentorProfile` (`alumniprofiles`) values and falls back to embedded `User.mentorProfile`:
   - `jobTitle` defaults to `"Mentor"`, `company` defaults to `"Independent"`, `industry` defaults to `"Technology"`.
   - `availability` resolves to `"stopped"` if capacity is paused (`acceptingRequests === false` / `status === "paused"`) or profile availability is `"stopped"`/`"waitlist"`.
   - `intakeStoppedByOfficer` is `true` only when stopped and `capacity.pauseSource === "officer"`.

---

## Editable Sections & Data Flow (`mentor-profile-editor.tsx`)

### 1. Hero Banner, Avatar & Identity
- **Banner & Avatar:** Uses shared `ImageUpload` calling `updateBannerUrl(url, publicId)` / `updateAvatarUrl(url, publicId)` (Cloudinary uploads with old-asset purging and discovery cache invalidation on avatar update).
- **Availability Toggle (`Accepting Mentees` / `Stopped`):**
  - Calls `updateMentorProfile({ availability: "open" | "stopped" })`.
  - Locked (`disabled`) when `intakeStoppedByOfficer === true`, displaying an officer hold banner with officer name, date, and reason.
  - Self-stopped mentors see an amber notice explaining they are hidden from student discovery until resumed.
- **Inline Header Edit Form (Single `Edit` button below `Accepting Mentees`):**
  - Edits **4 fields** in one form:
    - **Position** (`jobTitle`, required, trimmed `1–100` chars)
    - **Company** (`company`, required, trimmed `1–100` chars)
    - **Professional Headline** (`headline`)
    - **Mentorship Bio & Approach** (`bio`)
  - Opening **Edit** (`handleOpenHeaderEdit`) re-syncs all 4 inputs from current `data` and clears prior errors.
  - Saving (`handleSaveHeader`) validates non-empty Position/Company client-side, calls `updateMentorProfile({ jobTitle, company, headline, bio })`, checks `res?.success` before updating local state and closing, and displays server errors inline if rejected.

### 2. Read-Only Impact & Capacity Row
- **Active Mentees & Capacity:** Displays `activeMentees / maxMentees` with an inline **Edit limit** control bounded strictly between `Math.max(1, activeMentees)` and `MAX_MENTEES_PER_MENTOR` (passed from `page.tsx`), showing toast feedback on invalid/rejected edits and backed by an atomic `activeMentees <= maxMentees` guard inside `updateMentorProfile({ maxMentees })` (`updateMentorCapacity` delegates to it).
- **Sessions Completed:** Computed via `getMentorImpactStats()`.
- **Average Rating:** Computed via `getMentorRatingSummary()` (shows `—` when `reviewCount === 0`).

### 3. Career Experience, Mentorship Areas, Skills & Featured Work
- **Career Experience:** Timeline sorted reverse-chronologically at display time via `sortExperienceDescending()` (`src/lib/utils/profile-view.ts` — `Present` roles first, then `endDate` desc, then `startDate` desc; shared across `/mentor/profile`, `/profile/[id]`, and the `/student/mentors` preview modal), with dynamic duration calculation (`formatDuration()`), add modal (`addMentorExperience`), and delete (`deleteMentorExperience`). *(Independent of the header Position/Company fields.)*
- **Mentorship Areas:** Add modal (`addMentorshipArea`) and delete (`deleteMentorshipArea`).
- **Skills & Expertise:** Inline form (`addMentorSkill`, case-insensitive duplicate guard in UI) and remove (`removeMentorSkill`), showing endorsement counts if `> 0`.
- **Featured Work & Writing:** Card grid with add modal (`addMentorFeaturedWork`) and delete (`deleteMentorFeaturedWork`).

---

## Backend Guarantees (`updateMentorProfile` in `src/actions/profile.ts`)

1. **Auth & Verification Guards:** Requires authenticated caller, `isMentorRole(role)`, `isVerified === true`, and `verificationStatus === "verified"`.
2. **Officer Lock Protection:** Refuses to reopen availability (`open`) if `MentorCapacity.pauseSource === "officer"`.
3. **Dual-Write Consistency:** Updates both `User.mentorProfile.*` and standalone `MentorProfile` (`upsert: true`) in parallel via `Promise.all`. *(Note: `currentCompany` subdocument is unused across `src/`; all readers use `jobTitle` and `company`.)*
4. **Partial-Update Validation:** `jobTitle` and `company` are validated (`string`, trimmed `1–100` chars) only when passed (`!== undefined`), so toggling availability or editing `maxMentees` never fails.
5. **Cache Invalidation & Revalidation:**
   - Calls `invalidateMentorDirectoryCache(userRecord.institutionId)` whenever any profile/header/availability/capacity field changes so `/student/mentors` and `/api/v1/mentors/discovery` reflect edits immediately.
   - Fires non-blocking `syncMentorProfileToMlService(userId)` (`src/lib/recommendation/sync.ts`) so BGE embeddings include updated `jobTitle`, `company`, `headline`, `bio`, skills, areas, experience, and featured work.
   - Revalidates `/mentor/profile`, `/mentor/dashboard`, `/student/mentors`, and `/profile/${userId}`.
