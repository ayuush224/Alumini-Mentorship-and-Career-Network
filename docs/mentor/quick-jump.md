# Quick Jump Command Palette (`QuickJumpPalette`)

This guide explains how the **Quick Jump** (`⌘K` / `Ctrl+K`) feature works across Alma, where every piece of its code lives, how actions execute across routes, and the known limitations to keep in mind when modifying it.

> **Source of truth:** Reflects the live implementation in [`src/components/shared/quick-jump-palette.tsx`](../../src/components/shared/quick-jump-palette.tsx) and its mounted headers and dashboard listeners.

---

## 1. Where the Code Lives

| Role / Layer | File | Lines | Responsibility |
| :--- | :--- | :--- | :--- |
| **Core Component** | [`src/components/shared/quick-jump-palette.tsx`](../../src/components/shared/quick-jump-palette.tsx) | `L1–L424` | Defines `QuickJumpRole`, `QuickJumpActionItem`, static role item registries (`MENTOR_ITEMS`, `STUDENT_ITEMS`, `OFFICER_ITEMS`), keyboard shortcuts, client-side search filtering, modal UI, and action execution. |
| **Mentor Header Mount** | [`src/app/(app)/mentor/_components/mentor-header.tsx`](../../src/app/(app)/mentor/_components/mentor-header.tsx) | `L9`, `L124` | Renders `<QuickJumpPalette role="mentor" />` in the top-right utility bar beside `NavNotifications` and `UserAccountMenu`. |
| **Student Header Mount** | [`src/app/(app)/student/_components/student-header.tsx`](../../src/app/(app)/student/_components/student-header.tsx) | `L9`, `L108` | Renders `<QuickJumpPalette role="student" />` in the student portal header. |
| **Officer Header Mount** | [`src/app/(app)/officer/_components/officer-header.tsx`](../../src/app/(app)/officer/_components/officer-header.tsx) | `L19`, `L249` | Renders `<QuickJumpPalette role="officer" />` in the officer portal header. |
| **Mentor Action Listener** | [`src/app/(app)/mentor/dashboard/_components/mentor-dashboard-view.tsx`](../../src/app/(app)/mentor/dashboard/_components/mentor-dashboard-view.tsx) | `L297–L318` | Listens for `window` `CustomEvent("alma:quick-action")` to open `ScheduleSessionModal` (`type: "mentor-schedule"`) or switch tabs (`type: "mentor-tab"`). |
| **Student Action Listener** | [`src/app/(app)/student/dashboard/_components/student-dashboard-view.tsx`](../../src/app/(app)/student/dashboard/_components/student-dashboard-view.tsx) | `L155–L172` | Listens for `window` `CustomEvent("alma:quick-action")` to switch tabs (`type: "student-tab"`). |

### Supporting Dependencies Imported by `QuickJumpPalette`
- **`useChatDrawer()`** ([`src/components/shared/chat-drawer.tsx`](../../src/components/shared/chat-drawer.tsx)) — Opens the global half-screen/maximized messaging drawer without leaving the current route.
- **`ModalPortal`** ([`src/components/shared/modal-portal.tsx`](../../src/components/shared/modal-portal.tsx)) — Renders the backdrop and dialog cleanly outside header stacking contexts.
- **`getNavTransitionTypes(pathname, item.href)`** ([`src/lib/nav-direction.ts`](../../src/lib/nav-direction.ts)) — Supplies directional View Transition hints to Next.js `router.push()`.
- **`useRouter` / `usePathname`** (`next/navigation`) — Detects whether the user is already on the target dashboard and handles client-side route navigation.
- **`Search`, `ArrowRight`, `X`** (`lucide-react`) — Icons for the trigger pill, input row, destination arrows, and close button.

> **Portal coverage:** System Administrators (`/admin/*`) do **not** currently mount `QuickJumpPalette`; `QuickJumpRole` only supports `"mentor" | "student" | "officer"`.

---

## 2. Data Model & Props

```ts
export type QuickJumpRole = "mentor" | "student" | "officer";

export interface QuickJumpActionItem {
  id: string;                                        // Stable React key
  label: string;                                     // Primary row title
  hint: string;                                      // Short description under the title
  section: "Navigate" | "Actions";                   // Right-aligned category label
  keywords: string;                                  // Extra search tokens (not displayed)
  href?: string;                                     // Fallback / route navigation target
  eventDetail?: { type: string; payload?: string };  // Payload for "alma:quick-action"
  opensChat?: boolean;                               // Calls chatDrawer.openChat()
}
```

`QuickJumpPalette` takes a single prop: `{ role: QuickJumpRole }`. It has **no API calls, no database reads, no Server Actions, and no caching**—all items are static client-side arrays selected via `useMemo`.

---

## 3. Complete Item Registry by Role

### Mentor (`MENTOR_ITEMS`, `L23–L94` — 8 items)

| ID | Label | Section | Behavior |
| :--- | :--- | :--- | :--- |
| `mentor-schedule` | Schedule a mentoring session | Actions | On `/mentor/dashboard`, dispatches `{ type: "mentor-schedule" }` to open `ScheduleSessionModal`. Elsewhere, navigates to `/mentor/dashboard`. |
| `mentor-chat` | Open Chat drawer | Actions | Calls `chatDrawer.openChat()` (declares `href: "/mentor/chat"`). |
| `mentor-overview` | Overview | Navigate | On `/mentor/dashboard`, switches tab to `overview`; else navigates to `/mentor/dashboard`. |
| `mentor-mentees` | Active Mentees | Navigate | On `/mentor/dashboard`, switches tab to `mentees`; else navigates to `/mentor/dashboard?tab=mentees`. |
| `mentor-requests` | Requests Queue | Navigate | On `/mentor/dashboard`, switches tab to `requests`; else navigates to `/mentor/dashboard?tab=requests`. |
| `mentor-sessions` | Sessions & Materials | Navigate | On `/mentor/dashboard`, switches tab to `sessions`; else navigates to `/mentor/dashboard?tab=sessions`. |
| `mentor-jobs` | Job Board & Referrals | Navigate | Navigates to `/mentor/jobs`. |
| `mentor-profile` | Profile & Availability | Navigate | Navigates to `/mentor/profile`. |

### Student (`STUDENT_ITEMS`, `L96–L156` — 7 items)

| ID | Label | Section | Behavior |
| :--- | :--- | :--- | :--- |
| `student-find-mentors` | Find Mentors | Actions | Navigates to `/student/mentors`. |
| `student-chat` | Open Chat drawer | Actions | Calls `chatDrawer.openChat()` (no fallback `href`). |
| `student-overview` | Overview | Navigate | On `/student/dashboard`, switches tab to `overview`; else navigates to `/student/dashboard`. |
| `student-mentorship` | My Mentorship Hub | Navigate | On `/student/dashboard`, switches tab to `mentorship`; else navigates to `/student/dashboard?tab=mentorship`. |
| `student-analytics` | Performance & Momentum | Navigate | On `/student/dashboard`, switches tab to `analytics`; else navigates to `/student/dashboard?tab=analytics`. |
| `student-jobs` | Job Feed & Referrals | Navigate | Navigates to `/student/jobs`. |
| `student-profile` | Profile & Portfolio | Navigate | Navigates to `/student/profile`. |

### Officer (`OFFICER_ITEMS`, `L158–L223` — 8 items)

Pure route navigation (no `opensChat` or `eventDetail` items):
- `officer-overview` → `/officer`
- `officer-verifications` → `/officer/verifications`
- `officer-momentum` → `/officer/momentum`
- `officer-capacity` → `/officer/capacity`
- `officer-governance` → `/officer/governance`
- `officer-reports` → `/officer/reports`
- `officer-support` → `/officer/support`
- `officer-profile` → `/officer/profile`

---

## 4. End-to-End Execution Flow

```mermaid
flowchart TD
    Trigger["Header button click OR Ctrl+K / Cmd+K"] --> Open["setOpen(true), reset query & activeIdx, focus input (20ms)"]
    Open --> Filter["Client-side case-insensitive substring match<br/>on label, hint, and keywords"]
    Filter --> Pick["Mouse click OR ArrowUp/ArrowDown + Enter"]
    Pick --> Close["setOpen(false)"]
    Close --> IsChat{"item.opensChat && chatDrawer?"}
    IsChat -- "Yes" --> Drawer["chatDrawer.openChat()"]
    IsChat -- "No" --> IsEvent{"item.eventDetail AND<br/>already on role dashboard?"}
    IsEvent -- "Yes" --> Dispatch["window.dispatchEvent(new CustomEvent('alma:quick-action', { detail }))"]
    Dispatch --> Listener["MentorDashboardView / StudentDashboardView<br/>updates tab (+ history.replaceState) or opens ScheduleSessionModal"]
    IsEvent -- "No" --> HasHref{"item.href?"}
    HasHref -- "Yes" --> Nav["router.push(item.href, { transitionTypes: getNavTransitionTypes(...) })"]
```

### Why `alma:quick-action` Exists
Because `QuickJumpPalette` lives inside the persistent **header** while tab state (`workspaceTab`) and `ScheduleSessionModal` state (`isCreateModalOpen`) live inside the **dashboard client component**, dispatching a `CustomEvent` avoids lifting all dashboard state up into a global context or forcing a full route transition when switching tabs on the same page.

When triggered **already on `/mentor/dashboard`** or **`/student/dashboard`**:
- `MentorDashboardView` handles:
  - `{ type: "mentor-schedule" }` → clears `scheduleTargetMenteeId` and calls `setIsCreateModalOpen(true)`.
  - `{ type: "mentor-tab", payload }` → validates against `["overview", "mentees", "requests", "sessions"]`, calls `setWorkspaceTab(nextTab)`, and syncs the URL using `window.history.replaceState(...)` (no server refetch).
- `StudentDashboardView` handles:
  - `{ type: "student-tab", payload }` → validates against `["overview", "mentorship", "analytics"]`, calls `setWorkspaceTab(nextTab)`, and syncs the URL using `window.history.replaceState(...)`.

When triggered from **another route** (e.g. `/mentor/jobs` or `/student/profile`), `onTargetDashboard` is `false`, so it falls through to `router.push(item.href, ...)`, and the destination page's `searchParams` (`?tab=...`) initializes the tab server-side.

---

## 5. Keyboard Interactions & Accessibility

- **Global shortcut (`L253–L264`):**
  - `(e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k"` calls `e.preventDefault()` and toggles `open`.
  - `Escape` closes the palette when `open` is `true`.
- **Auto-focus & reset (`L266–L272`):** Whenever `open` becomes `true`, `query` resets to `""`, `activeIdx` resets to `0`, and `inputRef.current?.focus()` runs after `20ms` so the dialog mounts before focusing.
- **List navigation (`L343–L355`):**
  - `ArrowDown` / `ArrowUp` wrap smoothly across `filtered.length`.
  - `Enter` executes `filtered[clampedActiveIdx]` (where `clampedActiveIdx` guards against out-of-bounds indices after filtering).
  - Hovering an option syncs `activeIdx` with the hovered row.
- **ARIA roles:** Trigger button carries `aria-label="Quick jump and search (Command K)"`, the modal uses `role="dialog" aria-modal="true" aria-label="Quick jump command palette"`, the results container uses `role="listbox"`, and each row uses `role="option" aria-selected={active}`.
- **Styling:** Uses the warm ivory/plum/burnt-orange palette (`bg-white`, `border-[#E6DDD0]`, `bg-[#FAF4EC]` active row, `text-primary-700` arrow) plus `.alma-backdrop-fade` and `.alma-pop-in` animations from `globals.css`.

---

## 6. Known Quirks & Limitations

1. **Mentor `"Schedule a mentoring session"` off-dashboard:** From `/mentor/profile`, `/mentor/jobs`, or `/mentor/chat`, selecting `mentor-schedule` navigates to `/mentor/dashboard` without a query trigger (e.g. `?action=schedule`), so the `ScheduleSessionModal` does **not** automatically open after navigation.
2. **Hardcoded `⌘K` badge (`L311`):** The trigger button always renders `⌘K`, even on Windows/Linux where `Ctrl+K` is the primary shortcut.
3. **No fallback `href` on `student-chat` (`L106–L112`):** Unlike `mentor-chat` (which sets `href: "/mentor/chat"`), `student-chat` relies solely on `chatDrawer` being present in the React tree.
4. **No Admin portal support:** `QuickJumpPalette` is not mounted in `/admin/*`, and `QuickJumpRole` excludes `"administrator"`.
5. **Static items only:** Search filters the hardcoded menu entries for the active role; it does not query MongoDB for mentees, mentors, jobs, or messages.

---

## 7. How to Add a New Quick Jump Entry

1. Append a `QuickJumpActionItem` to `MENTOR_ITEMS`, `STUDENT_ITEMS`, or `OFFICER_ITEMS` inside [`src/components/shared/quick-jump-palette.tsx`](../../src/components/shared/quick-jump-palette.tsx).
2. If the action only navigates to a route, set `href` and leave `eventDetail` / `opensChat` omitted.
3. If the action should mutate state inside `/mentor/dashboard` or `/student/dashboard` without reloading, set both `href` (for off-dashboard navigation) and `eventDetail`, then handle the new `detail.type` inside the matching `handleQuickAction` listener.
4. Keep `keywords` rich with plain-language synonyms so users find the entry quickly regardless of phrasing.
