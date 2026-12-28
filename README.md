# CheckInDesk

A focused, dark, single-screen workspace for daily project check-ins. Owners log progress, blockers, and the next meeting; reviewers get a private link to approve, suggest a new time, or leave a quick note.

Built with **Next.js 16 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS v4**, and **lucide-react**. Data is persisted to a local JSON file — no database setup required.

## Getting started

```bash
npm install
npm run dev
```

Open [http://localhost:3000](http://localhost:3000). Unauthenticated visitors are redirected to `/login`. The workspace seeds itself on first request with demo data anchored to the current day in **Asia/Dhaka (UTC+6)** and rolls forward automatically when the calendar day changes.

### Environment variables

Copy `.env.example` to `.env.local` and set the values below (or set them in `.env`; `.env.local` takes precedence over `.env`). A local `OWNER_SECRET` is already configured in `.env.local` so the app runs with the credentials in `.env`.

| Variable | Purpose |
| --- | --- |
| `ADMIN_PHONE` | Owner login phone number (accepts full or local 11-digit form) |
| `ADMIN_PASSWORD` | Owner login password (can be overridden in Admin Settings) |
| `OWNER_SECRET` | HMAC signing secret for the HttpOnly admin session cookie (`SESSION_SECRET` also accepted as an alias) |
| `COOKIE_SECURE` | Optional; set to `true` when serving over HTTPS |

```bash
npm run typecheck   # tsc --noEmit
npm run lint        # eslint .
npm run build       # production build
npm run start       # serve the production build
```

## What's in the box

### Admin authentication

- `/login` has only phone number + password (no public signup). Successful sign-in sets an HMAC-signed `HttpOnly` session cookie (7 days, `SameSite=Lax`, versioned against the current password).
- `/` and every owner API route require a valid session; reviewer links (`/sync/[token]`) work independently via their private tokens.
- **Admin settings** (gear icon in the owner header) lets you change the password (verifies the current password, validates the new one, stores a `scrypt` hash in `data/db.json` that overrides `ADMIN_PASSWORD`, refreshes the current cookie and invalidates older sessions) or log out.

### Owner workspace (`/`)

- **Workspace tabs** — **Today** (default: only today's `Asia/Dhaka` check-in card plus the active meeting summary), **All** (full timeline across every date), and **Meetings** (complete meeting log/history with weekday + date + time, online link or in-person venue, status such as **Held / Completed**, **Approved**, **Rescheduled / Changed**, **Cancelled**, and attached notes). Clicking a date on the mini calendar jumps to the filtered check-in.
- **Check-in composer** — collapsed by default with a keyed inline form: multi-project rows (up to 8), project name, summary, status select, 0–100% slider coupled to status, expandable PR/Live link + blocker and **Idea & Note** fields, and an inline Next Meeting strip (date, time, duration, agenda, **Online (Link)** / **In-Person (Manual)** mode toggle with a Meet/Zoom URL or a required Location / Place field).
- **Inline project updates** — each project row has an inline editor for progress `%`, status, idea, and note; the dedicated `PATCH` route updates only that entry so meeting history and conversation notes stay intact.
- **Live conflict warnings** — overlapping meeting slots are flagged inline while composing and when reviewing a reschedule.
- **Check-in timeline** — newest-first cards with date badge, average-progress pill, `Updated` tag, per-project 4px gradient progress bars, status pills, idea/note/blocker callouts, reviewer response strips, a **Notes & conversation** thread, and owner reschedule controls. Edit/delete controls appear on hover/focus.
- **Next Meeting hero** — formatted date and time directly under the heading in `Asia/Dhaka` (`tabular-nums`), live/upcoming countdown, agenda, mode-aware join/venue block, and `.ics` calendar invite download:
  - **Online (`ONLINE`)** — optional Meet/Zoom URL validated as `http(s)`; renders a Join Meeting link when present.
  - **In-Person (`IN_PERSON`)** — required `location` (office desk, room, floor, venue); renders an `In-Person` pill with a map-pin location and no join link.
  - `.ics` export sets `LOCATION` to the meeting URL for online meetings and the venue for in-person meetings (no `URL` property for in-person).
- **Mini monthly calendar** — month navigation, activity dots (indigo check-in, amber pending, emerald approved, sky rescheduled), click-to-filter timeline, and inline overlap warnings for a selected day.
- **Quick stats** — total check-ins and pending approvals.
- **Subscribers drawer** — add reviewers (role + name), copy their private `/sync/<token>` links, open them, revoke/restore access with an accessible confirm dialog.
- **Notes visibility** — notes from either side appear chronologically in a **Notes & conversation** thread on the owner card (`Today`, `All`, `Meetings`) and the reviewer view, alongside a compact latest-note preview in the reviewer action bar.
- **Two-way reschedule workflow** — reviewer time suggestions are stored as `pendingProposedAt` / `pendingNote` with status `PENDING_ADMIN_APPROVAL` (not applied immediately) and raise an admin notification containing the exact requested date/time. Owner cards and the Meetings tab show **"New date requested: [Weekday, Date, Time (Asia/Dhaka)]"** with **Approve New Time** and **Decline / Cancel** (plus an optional counter-proposal). Approval moves `proposedAt` and the active slot to the requested date/time as `APPROVED` and pushes the previous slot to `history[]`; declining/cancelling (by Admin or Reviewer) marks the meeting `CANCELLED` with a rose badge on the card, Meetings tab, and Mini Calendar. Only the single active date is approved on the calendar and Next Meeting hero; cancelled slots are excluded from the hero and conflict checks.
- **Activity bell** — numeric unread count badge (`1`, `2`, `9+`) for reviewer approvals, date suggestions, cancellations, and notes; mark individual items or all read, persisted across refreshes.

### Reviewer view (`/sync/[token]`)

- Read-only timeline (no composer, edit/delete controls, subscriber drawer, or owner CTAs).
- Sticky three-action review bar on the latest check-in, including the meeting mode, venue/link, and date/time:
  - **Approve** — one click approves the check-in, or confirms an admin counter-proposed time.
  - **Suggest New Time** — date/time picker + optional note, with future-time validation and conflict warnings; submits a `PENDING_ADMIN_APPROVAL` request and triggers an admin notification. Clear status callouts show whether the request is awaiting admin approval, declined with a note, or countered by the admin.
  - **Quick Note** — short feedback appended to the conversation thread without changing approval state.

### Demo reviewer links

| Reviewer | Role | Link |
| --- | --- | --- |
| Saifur Rana | Boss | `/sync/saifur-4f8a2c91d3e7` |
| Nusrat Jahan | Team Lead | `/sync/nusrat-9b1e7a52c6f0` |

Revoked or unknown tokens show a clear inactive-link state. New subscribers get a unique `name-<12hex>` token.

## API surface

| Method | Route | Purpose |
| --- | --- | --- |
| `POST` | `/api/auth/login` | Admin sign-in, sets HMAC HttpOnly session cookie |
| `POST` | `/api/auth/logout` | Clears admin session |
| `POST` | `/api/auth/password` | Verify current password, save scrypt hash, refresh cookie |
| `GET` | `/api/state` | Owner workspace state (admin only) |
| `POST` | `/api/checkins` | Create or update a check-in (`id` present = update) |
| `PATCH` | `/api/checkins/[id]` | Update an existing check-in by id (same-date edits never conflict) |
| `DELETE` | `/api/checkins/[id]` | Delete a check-in |
| `PATCH` | `/api/checkins/[id]/entries/[entryId]` | Inline update of progress, status, idea, note |
| `POST` | `/api/admin/reschedule` | Admin approve / reject / counter-propose a reschedule |
| `POST` | `/api/activity/read` | Mark all activity read |
| `POST` | `/api/subscribers` | Add a reviewer and mint a link |
| `PATCH` | `/api/subscribers/[id]` | Revoke / restore access |
| `POST` | `/api/sync/[token]/respond` | Reviewer approve / request new time / note |

Owner edits re-open a check-in for sign-off: the previous response is cleared, the meeting returns to `PENDING`, and the card is marked `Updated`, while meeting `history[]`, `notes[]`, and pending reschedule context are preserved. Reviewer actions append activity for the owner and update the check-in/meeting atomically.

Meetings carry `meetingType` (`ONLINE` | `IN_PERSON`, defaulting to `ONLINE`) and an optional `location`. Existing `data/db.json` files created before this field existed are migrated on load, and API requests omitting `meetingType` remain backward compatible.

## Project structure

```
src/
  app/
    api/                    Route handlers (nodejs runtime, force-dynamic)
    sync/[token]/page.tsx   Reviewer view route
    login/page.tsx          Admin sign-in page
    globals.css             Tailwind v4 theme tokens, range styling, shimmer, motion
    layout.tsx              Fonts, metadata, ToastProvider
    page.tsx                Owner workspace (auth-guarded)
  components/
    layout/                 AppHeader, MobileTabs, NotificationBell
    ui/                     Button, Field controls, StatusPill, ProgressBar, Toast,
                            ConfirmDialog, EmptyState, Skeleton, Logo
    LoginForm.tsx           Phone + password sign-in form
    OwnerWorkspace.tsx      Owner state orchestration + responsive layout
    ReviewerView.tsx        Reviewer fetch/loading/error/invalid states
    WorkspaceTabs.tsx       Today | All | Meetings tabs
    MeetingsLog.tsx         Complete meeting history log
    NoteThread.tsx          Shared reviewer/admin conversation thread
    AdminReschedulePanel.tsx Admin approve / decline / counter-propose controls
    AdminSettingsDrawer.tsx Change password + logout
    CheckInComposer.tsx     Collapsed card + keyed draft form
    CheckInCard.tsx / CheckInFeed.tsx
    NextMeetingCard.tsx / MiniCalendar.tsx / QuickStats.tsx
    ReviewerActionBar.tsx / SubManagerDrawer.tsx / WorkspaceSkeleton.tsx
  lib/
    auth.ts                 scrypt hashing + HMAC session cookies
    http.ts                 JSON error + body helpers
    types.ts                Shared domain + API types
    date.ts                 Dhaka timezone date/time helpers
    status.ts               Status, meeting, decision metadata
    meetings.ts             Active slots, overlap, next-meeting + full log
    validation.ts           Server-side request parsers
    seed.ts                 Dynamic demo seed
    store.ts                Serialized, atomic JSON persistence
    ics.ts                  RFC 5545 invite generation + download
    client.ts / hooks.ts    Typed fetch wrapper + ticking clock
data/
  db.json                   Created on first request (gitignored)
```

## Design notes

- **Tokens** live in `src/app/globals.css` via Tailwind v4 `@theme`: canvas `#09090B`, surface `#111114`, inner box `#16161A`, elevated `#1C1C21`, hairline borders, indigo accent, and semantic emerald/amber/sky/rose status tones.
- **Typography** uses self-hosted variable Inter for UI and JetBrains Mono with `tabular-nums` for dates, times, percentages, and countdowns.
- **Motion** is 150–200ms with reduced-motion support; focus states use visible indigo rings. Inline styles are limited to dynamic progress widths and the range slider fill variable.
- **Responsive** layout collapses to a sticky `Feed | Calendar` tab switcher under the header on mobile; all screens were checked for horizontal overflow down to 320px.
- **Date integrity** — calendar dates are stored as `YYYY-MM-DD` and times as `HH:mm` in Asia/Dhaka, converted via an explicit `+06:00` offset. Formatting is deterministic (`en-US`, `Asia/Dhaka`).
- **Persistence** — reads and writes are serialized through an in-process queue; writes go to a temp file and rename atomically. A malformed or missing store is reseeded.

## Resetting demo data

Delete `data/db.json` and reload the workspace. It will be recreated from the seed relative to the current Dhaka date.
