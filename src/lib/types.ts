export type EntryStatus = "APPROVED" | "PENDING" | "RESCHEDULED" | "BLOCKED" | "CANCELLED";

export type MeetingStatus =
  | "PENDING"
  | "APPROVED"
  | "RESCHEDULED"
  | "PENDING_ADMIN_APPROVAL"
  | "PENDING_REVIEWER_APPROVAL"
  | "CANCELLED";

export type MeetingType = "ONLINE" | "IN_PERSON";

export type ReviewDecision = "APPROVED" | "RESCHEDULED" | "NOTE" | "CANCELLED";

export type ViewMode = "owner" | "reviewer";

export type NoteAuthorRole = "ADMIN" | "REVIEWER";

export interface NoteItem {
  id: string;
  author: string;
  role: NoteAuthorRole;
  text: string;
  /** ISO timestamp. */
  at: string;
}

export interface MeetingHistoryEntry {
  id: string;
  /** ISO instant of the previous meeting date + time (Asia/Dhaka). */
  previousAt: string;
  /** ISO instant of the date + time this meeting changed to (Asia/Dhaka). */
  changedToAt: string;
  status: "RESCHEDULED" | "CANCELLED" | "APPROVED";
  by: string;
  note?: string;
  /** ISO timestamp when the change was recorded. */
  timestamp: string;
}

export interface RescheduleRequest {
  /** ISO instant of the proposed date + time (Asia/Dhaka). */
  requestedAt: string;
  requestedBy: string;
  note?: string;
  status: "PENDING_ADMIN_APPROVAL" | "PENDING_REVIEWER_APPROVAL" | "APPROVED" | "REJECTED";
  /** ISO timestamp when the request was created. */
  createdAt: string;
  decidedAt?: string;
  decidedBy?: string;
  decisionNote?: string;
  /** True when the admin counter-proposed this slot. */
  countered?: boolean;
}

export interface Meeting {
  /** Calendar date in Asia/Dhaka, formatted YYYY-MM-DD. Single active confirmed date. */
  date: string;
  /** 24h time in Asia/Dhaka, formatted HH:mm. */
  time: string;
  durationMin: number;
  agenda: string;
  /** ONLINE meetings use `url`; IN_PERSON meetings use `location`. Legacy records default to ONLINE. */
  meetingType: MeetingType;
  /** Meeting link for ONLINE meetings. */
  url?: string;
  /** Place / venue for IN_PERSON meetings, e.g. "Meeting room 3B · 4th floor". */
  location?: string;
  status: MeetingStatus;
  /** ISO instant of the single active confirmed slot (Asia/Dhaka), synced with date + time. */
  proposedAt?: string;
  /** ISO instant of a reviewer's proposed new date/time awaiting admin approval. */
  pendingProposedAt?: string;
  /** Note attached to the pending proposal. */
  pendingNote?: string;
  /** Prior dates/changes — old dates are never kept as active approved slots. */
  history?: MeetingHistoryEntry[];
  /** Pending two-way reschedule request between reviewer and admin. */
  rescheduleRequest?: RescheduleRequest;
}

export interface CheckInEntry {
  id: string;
  project: string;
  summary: string;
  status: EntryStatus;
  /** Integer between 0 and 100. */
  progress: number;
  link?: string;
  blocker?: string;
  /** Optional forward-looking idea for this project. */
  idea?: string;
  /** Optional contextual note for this project. */
  note?: string;
}

export interface ReviewerResponse {
  decision: ReviewDecision;
  note?: string;
  suggestedDate?: string;
  suggestedTime?: string;
  /** ISO timestamp. */
  respondedAt: string;
  respondedBy: string;
  respondedById: string;
}

export interface CheckIn {
  id: string;
  /** Calendar date in Asia/Dhaka, formatted YYYY-MM-DD. */
  date: string;
  entries: CheckInEntry[];
  meeting?: Meeting;
  response?: ReviewerResponse;
  /** Chronological conversation thread visible to both admin and reviewers. */
  notes?: NoteItem[];
  createdAt: string;
  updatedAt: string;
  edited: boolean;
}

export type SubscriberRole = "Boss" | "Team Lead" | "Client" | "Stakeholder";

export interface Subscriber {
  id: string;
  name: string;
  role: SubscriberRole;
  token: string;
  createdAt: string;
  revokedAt?: string | null;
}

export type ActivityKind = "approved" | "rescheduled" | "note" | "cancelled" | "checkin" | "subscriber";

export interface ActivityItem {
  id: string;
  kind: ActivityKind;
  title: string;
  detail?: string;
  /** ISO timestamp. */
  at: string;
  read: boolean;
}

export interface WorkspaceState {
  checkIns: CheckIn[];
  subscribers: Subscriber[];
  activity: ActivityItem[];
  /** Today's date in Asia/Dhaka (YYYY-MM-DD) at the time of the response. */
  today: string;
  /** Server "now" as an ISO timestamp. */
  serverNow: string;
  /** Configured admin login phone, for the settings drawer. */
  adminPhone: string;
  /** True when a password changed in Admin Settings overrides the env password. */
  hasCustomPassword: boolean;
}

export interface ReviewerWorkspaceState {
  checkIns: CheckIn[];
  reviewer: Pick<Subscriber, "id" | "name" | "role">;
  today: string;
  serverNow: string;
}

export interface CheckInEntryInput {
  id?: string;
  project: string;
  summary: string;
  status: EntryStatus;
  progress: number;
  link?: string;
  blocker?: string;
  idea?: string;
  note?: string;
}

export interface MeetingInput {
  date: string;
  time: string;
  durationMin: number;
  agenda: string;
  /** Optional for backward compatibility — omitted values default to ONLINE. */
  meetingType?: MeetingType;
  /** Meeting link for ONLINE meetings. */
  url?: string;
  /** Place / venue for IN_PERSON meetings (required by the parser for IN_PERSON). */
  location?: string;
}

export interface SaveCheckInPayload {
  date: string;
  entries: CheckInEntryInput[];
  meeting: MeetingInput | null;
}

export interface SaveCheckInRequest extends SaveCheckInPayload {
  id?: string;
}

export interface ReviewRespondRequest {
  checkInId: string;
  decision: ReviewDecision;
  note?: string;
  suggestedDate?: string;
  suggestedTime?: string;
}

export interface AdminRescheduleRequest {
  checkInId: string;
  action: "APPROVE" | "REJECT" | "COUNTER";
  note?: string;
  suggestedDate?: string;
  suggestedTime?: string;
}

export interface EntryPatchRequest {
  checkInId: string;
  entryId: string;
  status: EntryStatus;
  progress: number;
  idea?: string;
  note?: string;
}

export interface SaveCheckInResponse {
  checkIn: CheckIn;
  created: boolean;
}

export interface ReviewRespondResponse {
  checkIn: CheckIn;
  activity: ActivityItem;
}

export interface AdminRescheduleResponse {
  checkIn: CheckIn;
  activity: ActivityItem;
}

export interface EntryPatchResponse {
  checkIn: CheckIn;
}
