import { addDays, defaultMeetingSlot, formatDateMedium, toDhakaInstant, todayDhaka } from "./date";
import type {
  ActivityItem,
  AssignedProject,
  CheckIn,
  CheckInEntry,
  FocusTodo,
  NoteItem,
  Subscriber,
} from "./types";

export interface Database {
  /** Dhaka date the demo workspace was last seeded/rolled for. */
  seedDate: string;
  checkIns: CheckIn[];
  subscribers: Subscriber[];
  activity: ActivityItem[];
  todos: FocusTodo[];
  assignedProjects?: AssignedProject[];
  lastReviewedAt?: string;
  lastReviewedBy?: string;
  /** scrypt password hash saved via Admin Settings; overrides ADMIN_PASSWORD in .env. */
  adminPasswordHash?: string;
  /** ISO timestamp of the last password change; also versions admin sessions. */
  adminUpdatedAt?: string;
}

function compact(dateStr: string): string {
  return dateStr.replace(/-/g, "");
}

function at(dateStr: string, timeStr: string): string {
  return toDhakaInstant(dateStr, timeStr).toISOString();
}

function makeNote(id: string, author: string, role: NoteItem["role"], text: string, timestamp: string): NoteItem {
  return { id, author, role, text, at: timestamp };
}

/**
 * Demo workspace seeded relative to "now" so the dashboard always has a live
 * upcoming meeting, recent history, calendar markers, and reviewer activity.
 */
export function createSeedDatabase(now: Date): Database {
  const today = todayDhaka(now);
  const yesterday = addDays(today, -1);
  const twoDaysAgo = addDays(today, -2);
  const threeDaysAgo = addDays(today, -3);
  const sixDaysAgo = addDays(today, -6);

  const slot = defaultMeetingSlot(now);
  const todayCreatedAt = new Date(now.getTime() - 95 * 60_000).toISOString();

  const todayEntries: CheckInEntry[] = [
    {
      id: `en_${compact(today)}_1`,
      project: "CheckInDesk Web App",
      summary: "Shipped the reviewer action bar, wired approve and reschedule endpoints, and polished the composer states.",
      status: "PENDING",
      progress: 75,
      link: "https://github.com/checkindesk/web/pull/48",
      idea: "Add inline progress editing so small updates don't need a full check-in rewrite.",
      note: "Ready for reviewer walkthrough.",
    },
    {
      id: `en_${compact(today)}_2`,
      project: "Client Onboarding Portal",
      summary: "Copy review pending from stakeholders; waiting on the final brand assets before the handoff screen.",
      status: "BLOCKED",
      progress: 45,
      link: "https://www.figma.com/file/checkindesk-onboarding",
      blocker: "Waiting on the brand asset pack from the client — blocks the final handoff screen.",
      idea: "Ship the handoff checklist once the brand kit lands.",
    },
    {
      id: `en_${compact(today)}_3`,
      project: "API Rate-Limit Rollout",
      summary: "Canary at 10% traffic, error budget holding steady. Roll to 50% after the review.",
      status: "PENDING",
      progress: 60,
    },
  ];

  const todayCheckIn: CheckIn = {
    id: `ci_${compact(today)}`,
    date: today,
    entries: todayEntries,
    meeting: {
      date: slot.date,
      time: slot.time,
      durationMin: 30,
      agenda: "Sprint 14 demo & blocker review — onboarding assets + rate-limit rollout",
      meetingType: "ONLINE",
      url: "https://meet.google.com/cid-demo-sync",
      status: "PENDING",
    },
    createdAt: todayCreatedAt,
    updatedAt: todayCreatedAt,
    edited: false,
  };

  const yesterdayCheckIn: CheckIn = {
    id: `ci_${compact(yesterday)}`,
    date: yesterday,
    entries: [
      {
        id: `en_${compact(yesterday)}_1`,
        project: "CheckInDesk Web App",
        summary: "Calendar markers and the one-click .ics export are wired up end to end.",
        status: "APPROVED",
        progress: 100,
        link: "https://github.com/checkindesk/web/pull/47",
      },
      {
        id: `en_${compact(yesterday)}_2`,
        project: "Client Onboarding Portal",
        summary: "Completed the welcome flow and workspace switcher.",
        status: "APPROVED",
        progress: 100,
      },
      {
        id: `en_${compact(yesterday)}_3`,
        project: "API Rate-Limit Rollout",
        summary: "Load-tested the 25% canary and started drafting the rollout checklist.",
        status: "PENDING",
        progress: 55,
      },
    ],
    meeting: {
      date: yesterday,
      time: "16:00",
      durationMin: 30,
      agenda: "Daily review — onboarding flow & canary results",
      meetingType: "ONLINE",
      url: "https://zoom.us/j/9876543210",
      status: "APPROVED",
    },
    response: {
      decision: "APPROVED",
      note: "Solid progress — green light on the rate-limit rollout.",
      respondedAt: at(yesterday, "18:40"),
      respondedBy: "Saifur Rana",
      respondedById: "sub_saifur",
    },
    notes: [makeNote("note_seed_1", "Saifur Rana", "REVIEWER", "Solid progress — green light on the rate-limit rollout.", at(yesterday, "18:40"))],
    createdAt: at(yesterday, "09:10"),
    updatedAt: at(yesterday, "09:42"),
    edited: true,
  };

  const twoDaysAgoCheckIn: CheckIn = {
    id: `ci_${compact(twoDaysAgo)}`,
    date: twoDaysAgo,
    entries: [
      {
        id: `en_${compact(twoDaysAgo)}_1`,
        project: "Mobile Push Notifications",
        summary: "Wired FCM payloads and tested deep links on Android.",
        status: "APPROVED",
        progress: 100,
        link: "https://github.com/checkindesk/mobile/pull/31",
      },
      {
        id: `en_${compact(twoDaysAgo)}_2`,
        project: "Billing Dashboard v2",
        summary: "Invoicing table and CSV export are in review with design.",
        status: "PENDING",
        progress: 70,
      },
      {
        id: `en_${compact(twoDaysAgo)}_3`,
        project: "Q1 Roadmap Draft",
        summary: "Collecting estimates from engineering pods before Friday's sync.",
        status: "PENDING",
        progress: 35,
      },
    ],
    meeting: {
      date: twoDaysAgo,
      time: "17:30",
      durationMin: 45,
      agenda: "Design review follow-up — billing dashboard & roadmap",
      meetingType: "IN_PERSON",
      location: "Meeting room 3B · 4th floor",
      status: "RESCHEDULED",
      history: [
        {
          id: "hist_seed_1",
          previousAt: at(twoDaysAgo, "16:00"),
          changedToAt: at(twoDaysAgo, "17:30"),
          status: "RESCHEDULED",
          by: "Nusrat Jahan",
          note: "The design review is running long — moved to 5:30 PM.",
          timestamp: at(twoDaysAgo, "17:05"),
        },
      ],
    },
    response: {
      decision: "RESCHEDULED",
      note: "Move the walkthrough to 5:30 PM — the design review is running long.",
      suggestedDate: twoDaysAgo,
      suggestedTime: "17:30",
      respondedAt: at(twoDaysAgo, "17:05"),
      respondedBy: "Nusrat Jahan",
      respondedById: "sub_nusrat",
    },
    notes: [makeNote("note_seed_2", "Nusrat Jahan", "REVIEWER", "Move the walkthrough to 5:30 PM — the design review is running long.", at(twoDaysAgo, "17:05"))],
    createdAt: at(twoDaysAgo, "09:20"),
    updatedAt: at(twoDaysAgo, "09:20"),
    edited: false,
  };

  const threeDaysAgoCheckIn: CheckIn = {
    id: `ci_${compact(threeDaysAgo)}`,
    date: threeDaysAgo,
    entries: [
      {
        id: `en_${compact(threeDaysAgo)}_1`,
        project: "CheckInDesk Web App",
        summary: "Finalized the composer layout and validation rules.",
        status: "APPROVED",
        progress: 100,
      },
      {
        id: `en_${compact(threeDaysAgo)}_2`,
        project: "API Rate-Limit Rollout",
        summary: "Staging canary is healthy; alerting dashboards are live.",
        status: "PENDING",
        progress: 65,
      },
      {
        id: `en_${compact(threeDaysAgo)}_3`,
        project: "Q1 Roadmap Draft",
        summary: "Estimate review moved to Monday — two pods are still finalizing scope.",
        status: "RESCHEDULED",
        progress: 40,
      },
    ],
    response: {
      decision: "NOTE",
      note: "Keep an eye on the rate-limit canary before widening the rollout. Good momentum on the composer.",
      respondedAt: at(threeDaysAgo, "19:05"),
      respondedBy: "Saifur Rana",
      respondedById: "sub_saifur",
    },
    notes: [
      makeNote(
        "note_seed_3",
        "Saifur Rana",
        "REVIEWER",
        "Keep an eye on the rate-limit canary before widening the rollout. Good momentum on the composer.",
        at(threeDaysAgo, "19:05"),
      ),
    ],
    createdAt: at(threeDaysAgo, "09:35"),
    updatedAt: at(threeDaysAgo, "09:35"),
    edited: false,
  };

  const sixDaysAgoCheckIn: CheckIn = {
    id: `ci_${compact(sixDaysAgo)}`,
    date: sixDaysAgo,
    entries: [
      {
        id: `en_${compact(sixDaysAgo)}_1`,
        project: "CheckInDesk Web App",
        summary: "Kickoff — scaffolded the Next.js workspace and design tokens.",
        status: "APPROVED",
        progress: 100,
        link: "https://github.com/checkindesk/web/pull/41",
      },
      {
        id: `en_${compact(sixDaysAgo)}_2`,
        project: "Client Onboarding Portal",
        summary: "Mapped the onboarding flow and drafted the first wireframes.",
        status: "PENDING",
        progress: 30,
      },
    ],
    createdAt: at(sixDaysAgo, "10:05"),
    updatedAt: at(sixDaysAgo, "10:05"),
    edited: false,
  };

  const subscribers: Subscriber[] = [
    {
      id: "sub_saifur",
      name: "Saifur Rana",
      role: "Boss",
      token: "saifur-4f8a2c91d3e7",
      createdAt: at(addDays(today, -12), "11:00"),
      revokedAt: null,
    },
    {
      id: "sub_nusrat",
      name: "Nusrat Jahan",
      role: "Team Lead",
      token: "nusrat-9b1e7a52c6f0",
      createdAt: at(addDays(today, -6), "09:15"),
      revokedAt: null,
    },
  ];

  // Newest first, matching upsertActivity's prepend order so the 30-item cap drops the oldest entries.
  const activity: ActivityItem[] = [
    {
      id: "act_seed_1",
      kind: "approved",
      title: "Saifur Rana approved your check-in",
      detail: `${formatDateMedium(yesterday)} · 3 projects · Avg 85%`,
      at: at(yesterday, "18:40"),
      read: false,
    },
    {
      id: "act_seed_2",
      kind: "rescheduled",
      title: "Nusrat Jahan suggested a new time",
      detail: `${formatDateMedium(twoDaysAgo)} · 5:30 PM — Move the walkthrough to 5:30 PM`,
      at: at(twoDaysAgo, "17:05"),
      read: true,
    },
    {
      id: "act_seed_3",
      kind: "note",
      title: "Saifur Rana left a quick note",
      detail: "Keep an eye on the rate-limit canary before widening the rollout.",
      at: at(threeDaysAgo, "19:05"),
      read: true,
    },
  ];

  return {
    seedDate: today,
    checkIns: [todayCheckIn, yesterdayCheckIn, twoDaysAgoCheckIn, threeDaysAgoCheckIn, sixDaysAgoCheckIn],
    subscribers,
    activity,
    todos: [],
  };
}
