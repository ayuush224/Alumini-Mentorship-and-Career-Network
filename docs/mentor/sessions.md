# Mentor Sessions (`sessions.md`)

Covers [`src/app/(app)/mentor/sessions/`](../../src/app/(app)/mentor/sessions/) (`3` files). The `/mentor/sessions` route redirects to `/mentor/dashboard?tab=sessions`, where `MentorSessionsView` renders embedded inside `MentorDashboardView`.

| File | Type | Purpose |
| :--- | :--- | :--- |
| [`loading.tsx`](../../src/app/(app)/mentor/sessions/loading.tsx) | Server Component | Renders `<DualColumnCardsSkeleton label="Loading sessions..." />` |
| [`page.tsx`](../../src/app/(app)/mentor/sessions/page.tsx) | Server Component | Verifies mentor session, then redirects to `/mentor/dashboard?tab=sessions` |
| [`_components/mentor-sessions-view.tsx`](../../src/app/(app)/mentor/sessions/_components/mentor-sessions-view.tsx) | Client Component (`851` lines) | Upcoming/Past/All tabs, scheduling modal trigger, status updates, and 1-hr material editor |

---

## Unified Dual-Layer Session Data

`loadMentorWorkspaceData()` (`src/lib/mentor-workspace-data.ts`) merges both session collections into a single sorted `MentorSessionItem[]`:
1. **Legacy `Session` (`sessions`):** Uses `calculateSessionInterval(date, time, durationMinutes)` (`src/lib/utils/scheduling.ts`) and attaches `SharedNote` docs mapped by `sessionId`.
2. **Slot-Guarded `MentorSession` (`mentorsessions`):** Deduplicates against legacy `Session` rows matching `meetingLink` or `_id`. Overlap safety is enforced in `src/lib/session-service.ts` via unique `{ mentorId, slot }` documents in `MentorSessionSlot`, reserving `Math.ceil(durationMinutes / 5)` 5-minute UTC buckets so custom non-multiples of 5 never under-reserve time.

Each session computes:
- `editCutoffTime`: `sessionEnd + 1 hour` (ISO string)
- `canEditMaterials`: `nowMs <= editCutoffTime && status !== "cancelled"`

---

## `MentorSessionsView` (`mentor-sessions-view.tsx`)

- **Props:** `initialSessions`, `activeMentees`, `mentorId`, `embedded?`.
- **Tabs:** `upcoming`, `past`, and `all` — partitioned dynamically using `isSessionUpcoming(session, nowMs)` (`src/lib/utils/session-time.ts`).
- **Scheduling:** Opens shared [`ScheduleSessionModal`](./_components.md#schedule-session-modaltsx-schedulesessionmodal) (presets `15/30/45/60/90` min or custom whole minutes `15–240`).
- **Status Updates (`handleUpdateStatus`):**
  - When cancelling (`"cancelled"`), calls `PATCH /api/sessions/${sessionId}/cancel` first (slot-guarded `MentorSession` route that releases `MentorSessionSlot` rows); if non-OK (e.g., legacy `Session`), falls back to `updateSessionStatusAction(sessionId, "cancelled")`.
  - When completing (`"completed"`), calls `updateSessionStatusAction(sessionId, "completed")`.
- **Preparation Materials Editor (1-Hour Post-Session Window):**
  - Available while `session.canEditMaterials === true`.
  - Allows updating note title, note content, removing an existing attachment, or uploading a replacement file via `uploadSessionAttachmentAction(formData)` (Cloudinary).
  - Persists edits via `updateSessionMaterialsAction(...)` and updates local state immediately on success.
  - Viewing/downloading files uses `getAttachmentViewUrl`, `getAttachmentDownloadUrl` (`/api/v1/chat/download`), `getFileTypeInfo`, and `formatAttachmentBytes` from `src/lib/chat-attachments.ts`.
- **Meeting Link Actions:** One-click copy-to-clipboard with transient confirmation state.
