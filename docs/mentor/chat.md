# Mentor Chat & Broadcasts (`chat.md`)

Covers [`src/app/(app)/mentor/chat/`](../../src/app/(app)/mentor/chat/) (`4` files) plus backing Server Actions in [`src/actions/chat.ts`](../../src/actions/chat.ts), [`src/actions/broadcast.ts`](../../src/actions/broadcast.ts), and [`src/actions/governance.ts`](../../src/actions/governance.ts).

| File | Type | Purpose |
| :--- | :--- | :--- |
| [`loading.tsx`](../../src/app/(app)/mentor/chat/loading.tsx) | Server Component | Renders `<ChatWorkspaceSkeleton />` |
| [`page.tsx`](../../src/app/(app)/mentor/chat/page.tsx) | Server Component | Loads active mentee conversations, last message preview, and officer broadcasts |
| [`_components/mentor-chat-workspace.tsx`](../../src/app/(app)/mentor/chat/_components/mentor-chat-workspace.tsx) | Client Component (`1,037` lines) | Multi-channel workspace (1:1 mentee chat, cohort broadcast, officer announcements, formal grievances) |
| [`_components/mentor-broadcast-feed.tsx`](../../src/app/(app)/mentor/chat/_components/mentor-broadcast-feed.tsx) | Client Component | 1-way cohort announcements & interactive polls over `private-mentor-broadcast-${mentorId}` |

---

## Server Data Loading (`page.tsx`)

1. Verifies `session` and `isMentorRole(session.role)` (else redirects to `/api/v1/auth/clear-session?next=%2Fmentor%2Fchat`).
2. Reads optional `searchParams`: `mentorshipId`, `menteeId` / `studentId` for deep-linked pre-selection.
3. Queries active `Mentorship` rows (`status: "active"`, `isDeleted: { $ne: true }`), batch-fetches `StudentProfile` docs (`avatarUrl`, `major`), and fetches the latest `Message` preview per mentorship (showing deleted/attachment/active placeholders).
4. Loads `getOfficerBroadcastsForRecipient()` in parallel with the latest 50 messages for the initially selected mentee (`initialSelectedMessages` / `initialSelectedMessagesMentorshipId`, with deleted message fields stripped) and renders `MentorChatWorkspace` inside a full-height overflow-hidden container.

---

## `MentorChatWorkspace` (`mentor-chat-workspace.tsx`)

Also rendered in compact slide-over mode (`compactDrawer={true}`) by the global `ChatDrawerProvider`.

### Channel Modes (`activeChannel`)
1. **`mentee` (1-on-1 Bilateral Chat):**
   - Scoped strictly to active `Mentorship` pairings with searchable mentee selector and dropdown switcher.
   - **Realtime:** Subscribes to Pusher private channel `private-chat-${mentorshipId}` (authorized by `POST /api/pusher/auth`) via ref-counted `acquirePusherChannel` / `releasePusherChannel`, `bindPusherConnectionState`, and `attachPrivateChannelAuthRetry` (single-flight `401` refresh + bounded backoff), binding:
     - `new-message` (reconciles matching in-flight `temp-` entries and deduplicates by `id`)
     - `message-edited`
     - `message-deleted`
     - `mentorship-terminated` (marks conversation read-only, stops polling, disables composer)
   - **Cleanup & Polling Fallback:** Unbinds only its own handler refs and releases the ref count on unmount or mentorship switch; skips redundant initial fetch when `initialSelectedMessages` is seeded by SSR (`page.tsx`) or `ChatDrawerProvider` (with `15s` cache); runs visibility- and channel-aware polling (`25s` connected / `4s` disconnected, paused while hidden or outside the `mentee` tab) merged with `mergePolledMessages()` (`src/lib/utils/realtime-sync.ts`).
   - **Draft Persistence:** Saves/restores unsent text per mentorship in `localStorage` key `alma_chat_draft_${mentorshipId}` and clears it on send.
   - **Attachments (`≤ 10MB`):** Staged locally first; images run through `compressChatImageFile()` (`src/lib/client-image-compression.ts`) and optional `ChatImageCropModal` before uploading via `uploadChatAttachmentAction(mentorshipId, formData)`. Downloads use `/api/v1/chat/download`.
   - **Edit & Soft-Delete Window:** Enforces `CHAT_MESSAGE_EDIT_WINDOW_MINUTES` (`15` min via `src/lib/chat-governance.ts` / `isMessageWithinEditWindow`). Pressing `Escape` cancels edit mode and restores the draft backup.
   - **Starter Prompts:** Offers 3 quick-start coaching messages for empty threads.
   - Uses shared `ChatThreadViewport`, `ChatComposerBar`, and `useToast`.
2. **`broadcast`:** Embeds `<MentorBroadcastFeed />`.
3. **`officer_announcements`:** Embeds `<OfficerAnnouncementsPanel />` with live unread count (`countUnreadAnnouncements`).
4. **`grievance`:** Embeds `<FormalGrievancePanel />` for institutional escalations.

---

## `MentorBroadcastFeed` (`mentor-broadcast-feed.tsx`)

- **Initial Load:** Calls `fetchBroadcastsAction(mentorId)`.
- **Realtime:** Subscribes to authenticated mentor channel `private-mentor-broadcast-${mentorId}` via ref-counted `acquirePusherChannel` / `releasePusherChannel` + `attachPrivateChannelAuthRetry`, binding `new-broadcast`, `poll-updated`, `poll-closed`, and `broadcast-deleted`.
- **Polling Fallback:** Visibility-aware refresh (`25s` connected / `10s` offline), skipping redundant state updates via `areBroadcastListsEqual()` (`src/lib/utils/realtime-sync.ts`).
- **Composer & Polls:**
  - Publishes text announcements via `createBroadcastAction({ content })`.
  - Deletes text announcements (after confirmation dialog) via `deleteBroadcastAction(broadcastId)`.
  - Launches interactive polls via shared `CreatePollModal` and renders/manages them via `BroadcastPollCard`.
- Shows an informational banner when `activeMenteesCount === 0` reminding the mentor that newly accepted mentees automatically gain access.
