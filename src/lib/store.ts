import { randomBytes, randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import {
  addDays,
  diffDays,
  formatDateLong,
  formatDateMedium,
  formatTime,
  isDateStr,
  isTimeStr,
  isoToDhakaDate,
  isoToDhakaTime,
  normalizeDateKey,
  shiftIso,
  toDhakaInstant,
  todayDhaka,
} from "./date";
import { createSeedDatabase, type Database } from "./seed";
import { getMongoDb } from "./mongodb";
import { collectMeetings, findExactTimeConflict } from "./meetings";
import { ENTRY_REACTION_OPTIONS } from "./types";
import type {
  ActivityItem,
  AdminRescheduleRequest,
  AdminRescheduleResponse,
  AssignedProject,
  AssignedProjectPriority,
  AssignedProjectStatus,
  CheckIn,
  CheckInEntry,
  EntryReaction,
  EntryPatchRequest,
  EntryPatchResponse,
  FocusTodo,
  Meeting,
  MeetingHistoryEntry,
  NoteAuthorRole,
  NoteItem,
  RescheduleRequest,
  ReviewerResponse,
  ReviewerWorkspaceState,
  ReviewRespondRequest,
  ReviewRespondResponse,
  SaveCheckInRequest,
  SaveCheckInResponse,
  Subscriber,
  WorkspaceState,
} from "./types";
import { averageProgress, clampProgress, sortCheckIns } from "./utils";

const DATA_DIR = process.env.VERCEL
  ? path.join("/tmp", "checkindesk")
  : path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "db.json");
const TMP_PATH = path.join(DATA_DIR, "db.json.tmp");
const ADMIN_NAME = (process.env.ADMIN_NAME || "Shoyaib").trim() || "Shoyaib";
const MAX_ACTIVITY = 30;
const MAX_NOTES = 100;
const LEGACY_REACTION_KEYS = new Map<string, EntryReaction["key"]>([
  ["\uD83D\uDC4D", "looks_good"],
  ["\uD83D\uDC40", "need_discussion"],
  ["\uD83D\uDD25", "great_progress"],
]);

export class StoreError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.name = "StoreError";
    this.status = status;
  }
}

/* -------------------------------------------------------------------------- */
/* Serialized file access                                                     */
/* -------------------------------------------------------------------------- */

const globalStore = globalThis as unknown as { __checkindeskQueue?: Promise<unknown> };

/** Runs store tasks one at a time so concurrent requests never clobber the file. */
function enqueue<T>(task: () => Promise<T>): Promise<T> {
  const previous = globalStore.__checkindeskQueue ?? Promise.resolve();
  const run = previous.then(task, task);
  globalStore.__checkindeskQueue = run.catch(() => undefined);
  return run;
}

function isDatabase(value: unknown): value is Database {
  if (typeof value !== "object" || value === null) return false;
  const db = value as Partial<Database>;
  return (
    typeof db.seedDate === "string" &&
    Array.isArray(db.checkIns) &&
    Array.isArray(db.subscribers) &&
    Array.isArray(db.activity)
  );
}

function makeNote(
  author: string,
  role: NoteAuthorRole,
  text: string,
  at: string,
  project?: Pick<NoteItem, "entryId" | "projectName">,
): NoteItem {
  return {
    id: `note_${randomBytes(6).toString("hex")}`,
    author,
    role,
    text,
    ...(project?.entryId ? { entryId: project.entryId } : {}),
    ...(project?.projectName ? { projectName: project.projectName } : {}),
    at,
  };
}

function appendNotes(existing: NoteItem[] | undefined, ...items: NoteItem[]): NoteItem[] {
  return [...(existing ?? []), ...items].slice(-MAX_NOTES);
}

function makeHistory(
  previousAt: string,
  changedToAt: string,
  status: MeetingHistoryEntry["status"],
  by: string,
  timestamp: string,
  note?: string,
): MeetingHistoryEntry {
  return {
    id: `hist_${randomBytes(6).toString("hex")}`,
    previousAt,
    changedToAt,
    status,
    by,
    timestamp,
    ...(note ? { note } : {}),
  };
}

/**
 * Backfills fields added after the first release so older db.json files keep
 * working. Meetings without `meetingType` default to ONLINE; legacy response
 * notes are lifted into the visible conversation thread.
 */
function migrateDatabase(db: Database): boolean {
  let changed = false;
  if (!Array.isArray(db.assignedProjects)) {
    db.assignedProjects = [];
    changed = true;
  }
  db.checkIns = db.checkIns.map((checkIn) => {
    let next = checkIn;
    let entriesChanged = false;
    const entries = next.entries.map((entry) => {
      if (typeof entry.summary !== "string") {
        entry = { ...entry, summary: "" };
        entriesChanged = true;
      } else if (entry.summary !== entry.summary.trim()) {
        entry = { ...entry, summary: entry.summary.trim() };
        entriesChanged = true;
      }
      if (!entry.reactions?.length) return entry;
      let entryChanged = false;
      const reactions = entry.reactions.flatMap((reaction) => {
        if (ENTRY_REACTION_OPTIONS.some((option) => option.key === reaction.key)) return [reaction];
        const oldEmoji = "emoji" in reaction && typeof reaction.emoji === "string" ? reaction.emoji : "";
        const key = LEGACY_REACTION_KEYS.get(oldEmoji);
        const option = ENTRY_REACTION_OPTIONS.find((item) => item.key === key);
        entryChanged = true;
        return option
          ? [{ key: option.key, label: option.label, by: reaction.by, at: reaction.at }]
          : [];
      });
      if (entryChanged) entriesChanged = true;
      return entryChanged ? { ...entry, reactions } : entry;
    });
    if (entriesChanged) {
      next = { ...next, entries };
      changed = true;
    }
    const meeting = next.meeting;
    if (meeting && meeting.meetingType !== "ONLINE" && meeting.meetingType !== "IN_PERSON") {
      next = { ...next, meeting: { ...meeting, meetingType: "ONLINE" } };
      changed = true;
    }
    if (next.meeting && !next.meeting.proposedAt) {
      const { date, time } = next.meeting;
      next = {
        ...next,
        meeting: { ...next.meeting, proposedAt: toDhakaInstant(date, time).toISOString() },
      };
      changed = true;
    }
    if (!next.notes && next.response?.note) {
      next = {
        ...next,
        notes: [
          makeNote(
            next.response.respondedBy,
            "REVIEWER",
            next.response.note,
            next.response.respondedAt,
          ),
        ],
      };
      changed = true;
    }
    return next;
  });

  // Normalize day keys and coalesce any legacy duplicate dates so each day has one check-in.
  const byDate = new Map<string, CheckIn>();
  const merged: CheckIn[] = [];
  for (const item of db.checkIns) {
    const key = normalizeDateKey(item.date);
    if (!key) continue;
    const normalized = key === item.date ? item : { ...item, date: key };
    if (key !== item.date) changed = true;
    const keeper = byDate.get(key);
    if (!keeper) {
      byDate.set(key, normalized);
      merged.push(normalized);
      continue;
    }
    changed = true;
    const keepIndex = merged.indexOf(keeper);
    const newer = normalized.updatedAt >= keeper.updatedAt ? normalized : keeper;
    const older = newer === normalized ? keeper : normalized;
    const combined: CheckIn = {
      ...newer,
      entries: [
        ...newer.entries,
        ...older.entries.filter((entry) => !newer.entries.some((existing) => existing.id === entry.id)),
      ],
      ...(older.notes?.length
        ? {
            notes: [
              ...(newer.notes ?? []),
              ...older.notes.filter((note) => !(newer.notes ?? []).some((existing) => existing.id === note.id)),
            ],
          }
        : {}),
      ...(newer.meeting || older.meeting
        ? {
            meeting: {
              ...(newer.meeting ?? older.meeting!),
              history: [...(newer.meeting?.history ?? []), ...(older.meeting?.history ?? [])],
            },
          }
        : {}),
    };
    byDate.set(key, combined);
    merged[keepIndex] = combined;
  }
  db.checkIns = merged;
  return changed;
}

/**
 * Demo workspaces stay fresh: when the Dhaka calendar day advances, every date
 * and timestamp is shifted forward by the elapsed days so the seeded upcoming
 * meeting, history, and reviewer activity remain relative to "today".
 */
function rollDatabase(db: Database, today: string): boolean {
  const delta = diffDays(today, db.seedDate);
  if (delta <= 0) return false;
  db.seedDate = today;
  db.checkIns = db.checkIns.map((checkIn) => ({
    ...checkIn,
    date: addDays(checkIn.date, delta),
    createdAt: shiftIso(checkIn.createdAt, delta),
    updatedAt: shiftIso(checkIn.updatedAt, delta),
    entries: checkIn.entries.map((entry) => ({
      ...entry,
      reactions: entry.reactions?.map((reaction) => ({ ...reaction, at: shiftIso(reaction.at, delta) })),
    })),
    notes: checkIn.notes?.map((item) => ({ ...item, at: shiftIso(item.at, delta) })),
    meeting: checkIn.meeting
      ? {
          ...checkIn.meeting,
          date: addDays(checkIn.meeting.date, delta),
          proposedAt: checkIn.meeting.proposedAt ? shiftIso(checkIn.meeting.proposedAt, delta) : undefined,
          pendingProposedAt: checkIn.meeting.pendingProposedAt
            ? shiftIso(checkIn.meeting.pendingProposedAt, delta)
            : undefined,
          history: checkIn.meeting.history?.map((item) => ({
            ...item,
            previousAt: shiftIso(item.previousAt, delta),
            changedToAt: shiftIso(item.changedToAt, delta),
            timestamp: shiftIso(item.timestamp, delta),
          })),
          rescheduleRequest: checkIn.meeting.rescheduleRequest
            ? {
                ...checkIn.meeting.rescheduleRequest,
                requestedAt: shiftIso(checkIn.meeting.rescheduleRequest.requestedAt, delta),
                createdAt: shiftIso(checkIn.meeting.rescheduleRequest.createdAt, delta),
                decidedAt: checkIn.meeting.rescheduleRequest.decidedAt
                  ? shiftIso(checkIn.meeting.rescheduleRequest.decidedAt, delta)
                  : undefined,
              }
            : undefined,
        }
      : undefined,
    response: checkIn.response
      ? {
          ...checkIn.response,
          respondedAt: shiftIso(checkIn.response.respondedAt, delta),
          ...(checkIn.response.suggestedDate ? { suggestedDate: addDays(checkIn.response.suggestedDate, delta) } : {}),
        }
      : undefined,
  }));
  db.subscribers = db.subscribers.map((subscriber) => ({
    ...subscriber,
    createdAt: shiftIso(subscriber.createdAt, delta),
    revokedAt: subscriber.revokedAt ? shiftIso(subscriber.revokedAt, delta) : subscriber.revokedAt,
  }));
  db.activity = db.activity.map((item) => ({ ...item, at: shiftIso(item.at, delta) }));
  db.todos = db.todos.map((todo) => ({ ...todo, createdAt: shiftIso(todo.createdAt, delta) }));
  if (db.lastReviewedAt) db.lastReviewedAt = shiftIso(db.lastReviewedAt, delta);
  return true;
}

async function persist(db: Database): Promise<void> {
  if (process.env.MONGODB_URI) {
    const mongoDb = await getMongoDb();
    await mongoDb.collection<{ _id: string; data: unknown }>("state").updateOne(
      { _id: "workspace" },
      { $set: { data: db } },
      { upsert: true },
    );
    return;
  }

  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(TMP_PATH, JSON.stringify(db, null, 2), "utf8");
  await fs.rename(TMP_PATH, DB_PATH);
}

async function loadDatabase(): Promise<Database> {
  let db: Database | null = null;
  if (process.env.MONGODB_URI) {
    const mongoDb = await getMongoDb();
    const document = await mongoDb
      .collection<{ _id: string; data: unknown }>("state")
      .findOne({ _id: "workspace" });
    if (document && isDatabase(document.data)) db = document.data;
  } else {
    try {
      const raw = await fs.readFile(DB_PATH, "utf8");
      const parsed: unknown = JSON.parse(raw);
      if (isDatabase(parsed)) db = parsed;
    } catch {
      db = null;
    }
  }

  const now = new Date();
  if (!db) {
    const seeded = createSeedDatabase(now);
    await persist(seeded);
    return seeded;
  }

  const needsTodosMigration = !Array.isArray(db.todos);
  db.todos = db.todos ?? [];
  if (!Array.isArray(db.todos)) db.todos = [];
  if (!Array.isArray(db.assignedProjects)) db.assignedProjects = [];
  const migrated = migrateDatabase(db);
  const rolled = rollDatabase(db, todayDhaka(now));
  if (needsTodosMigration || migrated || rolled) {
    await persist(db);
  }
  return db;
}

/* -------------------------------------------------------------------------- */
/* Admin credentials                                                           */
/* -------------------------------------------------------------------------- */

export interface AdminAuthConfig {
  /** scrypt hash persisted in data/db.json, if the password was changed in-app. */
  passwordHash?: string;
  /** Versions signed session cookies so old sessions expire on password change. */
  sessionVersion: string;
}

export async function getAdminAuthConfig(): Promise<AdminAuthConfig> {
  return enqueue(async () => {
    const db = await loadDatabase();
    return {
      passwordHash: db.adminPasswordHash,
      sessionVersion: db.adminUpdatedAt ?? "env-initial",
    };
  });
}

export async function setAdminPasswordHash(passwordHash: string, updatedAt: string): Promise<void> {
  return enqueue(async () => {
    const db = await loadDatabase();
    db.adminPasswordHash = passwordHash;
    db.adminUpdatedAt = updatedAt;
    await persist(db);
  });
}

/* -------------------------------------------------------------------------- */
/* Helpers                                                                    */
/* -------------------------------------------------------------------------- */

function sortSubscribers(subscribers: Subscriber[]): Subscriber[] {
  return [...subscribers].sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));
}

function truncate(text: string, max: number): string {
  return text.length > max ? `${text.slice(0, max - 1).trimEnd()}…` : text;
}

function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 18);
  return slug || "reviewer";
}

function uniqueToken(db: Database, name: string): string {
  let token = "";
  do {
    token = `${slugify(name)}-${randomBytes(6).toString("hex")}`;
  } while (db.subscribers.some((subscriber) => subscriber.token === token));
  return token;
}

/** Human-friendly Dhaka slot label for notifications, e.g. "Friday, December 25 at 11:30 AM (Asia/Dhaka)". */
function slotText(dateStr: string, timeStr: string): string {
  return `${formatDateLong(dateStr)} at ${formatTime(timeStr)} (Asia/Dhaka)`;
}

function defaultAgenda(checkIn: CheckIn): string {
  const projects = checkIn.entries.map((entry) => entry.project).filter(Boolean);
  if (projects.length === 0) return "Check-in review";
  const head = projects.slice(0, 2).join(" & ");
  const tail = projects.length > 2 ? ` +${projects.length - 2} more` : "";
  return truncate(`Review — ${head}${tail}`, 160);
}

function upsertActivity(db: Database, item: ActivityItem): void {
  db.activity = [item, ...db.activity].slice(0, MAX_ACTIVITY);
}

/* -------------------------------------------------------------------------- */
/* Owner queries & mutations                                                  */
/* -------------------------------------------------------------------------- */

export async function getWorkspaceState(): Promise<WorkspaceState> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const now = new Date();
    return {
      checkIns: sortCheckIns(db.checkIns),
      subscribers: sortSubscribers(db.subscribers),
      activity: db.activity,
      todos: db.todos,
      assignedProjects: db.assignedProjects ?? [],
      adminName: ADMIN_NAME,
      lastReviewedAt: db.lastReviewedAt,
      lastReviewedBy: db.lastReviewedBy,
      today: todayDhaka(now),
      serverNow: now.toISOString(),
      adminPhone: (process.env.ADMIN_PHONE ?? "").trim(),
      hasCustomPassword: Boolean(db.adminPasswordHash),
    };
  });
}

export async function createFocusTodo(input: Pick<FocusTodo, "text" | "category">): Promise<FocusTodo> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const text = input.text.trim().slice(0, 200);
    if (!text) throw new StoreError(400, "Enter a focus task.");
    const todo: FocusTodo = {
      id: `todo_${randomUUID().replace(/-/g, "").slice(0, 12)}`,
      text,
      category: input.category,
      done: false,
      createdAt: new Date().toISOString(),
    };
    db.todos = [todo, ...db.todos];
    await persist(db);
    return todo;
  });
}

export async function toggleFocusTodo(id: string): Promise<FocusTodo> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const index = db.todos.findIndex((todo) => todo.id === id);
    if (index === -1) throw new StoreError(404, "That focus task no longer exists.");
    const todo = { ...db.todos[index], done: !db.todos[index].done };
    db.todos[index] = todo;
    await persist(db);
    return todo;
  });
}

export async function deleteFocusTodo(id: string): Promise<void> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const todos = db.todos.filter((todo) => todo.id !== id);
    if (todos.length === db.todos.length) throw new StoreError(404, "That focus task no longer exists.");
    db.todos = todos;
    await persist(db);
  });
}

export async function saveCheckIn(request: SaveCheckInRequest): Promise<SaveCheckInResponse> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const now = new Date();
    const nowIso = now.toISOString();

    const normalizedDate = normalizeDateKey(request.date);
    if (!normalizedDate) throw new StoreError(400, "A valid check-in date is required.");

    let index = -1;
    if (request.id) index = db.checkIns.findIndex((checkIn) => checkIn.id === request.id);
    if (index === -1) {
      index = db.checkIns.findIndex((checkIn) => normalizeDateKey(checkIn.date) === normalizedDate);
    }

    const existing = index >= 0 ? db.checkIns[index] : undefined;
    if (request.id && !existing) {
      throw new StoreError(404, "That check-in no longer exists.");
    }

    // Updating the record being edited on its own date is never a duplicate-date conflict.
    const editingId = existing?.id ?? request.id;
    const editingSameDate = Boolean(existing && normalizeDateKey(existing.date) === normalizedDate);
    const dateTaken =
      !editingSameDate &&
      db.checkIns.some(
        (record) => record.id !== editingId && normalizeDateKey(record.date) === normalizedDate,
      );
    if (dateTaken) {
      throw new StoreError(409, `A check-in already exists for ${formatDateMedium(normalizedDate)}.`);
    }

    if (
      request.meeting &&
      findExactTimeConflict(
        collectMeetings(db.checkIns),
        request.meeting.date,
        request.meeting.time,
        existing?.id,
      )
    ) {
      throw new StoreError(409, "This time slot is already booked.");
    }

    const previousEntries = new Map((existing?.entries ?? []).map((entry) => [entry.id, entry]));
    const entries: CheckInEntry[] = request.entries.map((entry) => {
      const id = entry.id && previousEntries.has(entry.id)
        ? entry.id
        : `en_${randomUUID().replace(/-/g, "").slice(0, 10)}`;
      const previousEntry = previousEntries.get(id);
      return {
        id,
        project: entry.project,
        summary: entry.summary?.trim() ?? "",
        status: entry.status,
        progress: clampProgress(entry.progress),
        ...(entry.link ? { link: entry.link } : {}),
        ...(entry.blocker ? { blocker: entry.blocker } : {}),
        ...(entry.idea ? { idea: entry.idea } : {}),
        ...(entry.note ? { note: entry.note } : {}),
        ...(previousEntry?.reactions ? { reactions: previousEntry.reactions } : {}),
      };
    });

    let meeting: Meeting | undefined;
    if (request.meeting) {
      const meetingType = request.meeting.meetingType ?? "ONLINE";
      const location = meetingType === "IN_PERSON" ? request.meeting.location : undefined;
      const url = meetingType === "ONLINE" ? request.meeting.url : undefined;
      const previous = existing?.meeting;
      const history = previous ? [...(previous.history ?? [])] : [];
      const nextAt = toDhakaInstant(request.meeting.date, request.meeting.time).toISOString();
      if (previous && (previous.date !== request.meeting.date || previous.time !== request.meeting.time)) {
        history.push(
          makeHistory(
            toDhakaInstant(previous.date, previous.time).toISOString(),
            nextAt,
            "RESCHEDULED",
            ADMIN_NAME,
            nowIso,
            "Meeting slot updated in the check-in.",
          ),
        );
      }
      const supersededRequest: RescheduleRequest | undefined =
        previous?.rescheduleRequest &&
        (previous.rescheduleRequest.status === "PENDING_ADMIN_APPROVAL" ||
          previous.rescheduleRequest.status === "PENDING_REVIEWER_APPROVAL")
          ? {
              ...previous.rescheduleRequest,
              status: "REJECTED",
              decidedAt: nowIso,
              decidedBy: ADMIN_NAME,
              decisionNote: "Superseded by an admin update to the meeting.",
            }
          : previous?.rescheduleRequest;

      meeting = {
        date: request.meeting.date,
        time: request.meeting.time,
        proposedAt: nextAt,
        durationMin: request.meeting.durationMin,
        agenda: request.meeting.agenda,
        meetingType,
        ...(url ? { url } : {}),
        ...(location ? { location } : {}),
        ...(history.length > 0 ? { history } : {}),
        ...(supersededRequest ? { rescheduleRequest: supersededRequest } : {}),
        // Any owner edit re-opens the meeting for reviewer sign-off.
        status: "PENDING",
      };
    }

    let saved: CheckIn;
    if (existing) {
      saved = {
        ...existing,
        date: normalizedDate,
        entries,
        meeting,
        response: undefined,
        updatedAt: nowIso,
        edited: true,
      };
      db.checkIns[index] = saved;
    } else {
      saved = {
        id: `ci_${randomUUID().replace(/-/g, "").slice(0, 12)}`,
        date: normalizedDate,
        entries,
        meeting,
        notes: [],
        createdAt: nowIso,
        updatedAt: nowIso,
        edited: false,
      };
      db.checkIns.push(saved);
    }

    await persist(db);
    return { checkIn: saved, created: !existing };
  });
}

export async function patchEntry(request: EntryPatchRequest): Promise<EntryPatchResponse> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const checkIn = db.checkIns.find((item) => item.id === request.checkInId);
    if (!checkIn) throw new StoreError(404, "That check-in no longer exists.");
    const entry = checkIn.entries.find((item) => item.id === request.entryId);
    if (!entry) throw new StoreError(404, "That project entry no longer exists.");

    const nowIso = new Date().toISOString();
    const updatedEntry: CheckInEntry = {
      ...entry,
      status: request.status,
      progress: clampProgress(request.progress),
      ...(request.summary !== undefined ? { summary: request.summary } : {}),
      ...(request.idea !== undefined ? { idea: request.idea } : { idea: undefined }),
      ...(request.note !== undefined ? { note: request.note } : { note: undefined }),
    };
    // Strip undefined keys so cleared idea/note fields don't linger in JSON.
    if (updatedEntry.idea === undefined) delete updatedEntry.idea;
    if (updatedEntry.note === undefined) delete updatedEntry.note;

    const updated: CheckIn = {
      ...checkIn,
      entries: checkIn.entries.map((item) => (item.id === entry.id ? updatedEntry : item)),
      updatedAt: nowIso,
      // Meeting (including history and pending requests) and conversation notes are untouched.
    };
    db.checkIns[db.checkIns.indexOf(checkIn)] = updated;
    await persist(db);
    return { checkIn: updated };
  });
}

export async function addOwnerNote(
  checkInId: string,
  text: string,
  entryId?: string,
  projectName?: string,
): Promise<{ checkIn: CheckIn }> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const checkIn = db.checkIns.find((item) => item.id === checkInId);
    if (!checkIn) throw new StoreError(404, "That check-in no longer exists.");

    let taggedProject: Pick<NoteItem, "entryId" | "projectName"> | undefined;
    if (entryId) {
      const entry = checkIn.entries.find((item) => item.id === entryId);
      if (!entry) throw new StoreError(404, "That project entry no longer exists.");
      taggedProject = { entryId: entry.id, projectName: entry.project };
    } else if (projectName) {
      taggedProject = { projectName };
    }

    const now = new Date().toISOString();
    const updated: CheckIn = {
      ...checkIn,
      notes: appendNotes(checkIn.notes, makeNote(ADMIN_NAME, "ADMIN", text, now, taggedProject)),
      updatedAt: now,
    };
    db.checkIns[db.checkIns.indexOf(checkIn)] = updated;
    await persist(db);
    return { checkIn: updated };
  });
}

export async function toggleNoteResolved(checkInId: string, noteId: string): Promise<{ checkIn: CheckIn }> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const checkIn = db.checkIns.find((item) => item.id === checkInId);
    if (!checkIn) throw new StoreError(404, "That check-in no longer exists.");
    const note = checkIn.notes?.find((item) => item.id === noteId);
    if (!note) throw new StoreError(404, "That note no longer exists.");

    const updatedAt = new Date().toISOString();
    const updated: CheckIn = {
      ...checkIn,
      notes: checkIn.notes?.map((item) =>
        item.id === noteId ? { ...item, resolved: !item.resolved } : item,
      ),
      updatedAt,
    };
    db.checkIns[db.checkIns.indexOf(checkIn)] = updated;
    await persist(db);
    return { checkIn: updated };
  });
}

export async function deleteCheckIn(id: string): Promise<void> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const before = db.checkIns.length;
    db.checkIns = db.checkIns.filter((checkIn) => checkIn.id !== id);
    if (db.checkIns.length === before) {
      throw new StoreError(404, "That check-in no longer exists.");
    }
    await persist(db);
  });
}

export async function markActivityRead(id?: string): Promise<void> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const next = id
      ? db.activity.map((item) => (item.id === id ? { ...item, read: true } : item))
      : db.activity.map((item) => ({ ...item, read: true }));
    if (next.some((item, index) => item.read !== db.activity[index].read)) {
      db.activity = next;
      await persist(db);
    }
  });
}

/* -------------------------------------------------------------------------- */
/* Subscribers                                                                */
/* -------------------------------------------------------------------------- */

export async function addSubscriber(name: string, role: Subscriber["role"]): Promise<Subscriber> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const subscriber: Subscriber = {
      id: `sub_${randomUUID().replace(/-/g, "").slice(0, 10)}`,
      name,
      role,
      token: uniqueToken(db, name),
      createdAt: new Date().toISOString(),
      revokedAt: null,
    };
    db.subscribers.unshift(subscriber);
    await persist(db);
    return subscriber;
  });
}

export async function setSubscriberRevoked(id: string, revoked: boolean): Promise<Subscriber> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const subscriber = db.subscribers.find((item) => item.id === id);
    if (!subscriber) throw new StoreError(404, "That subscriber no longer exists.");
    subscriber.revokedAt = revoked ? new Date().toISOString() : null;
    await persist(db);
    return subscriber;
  });
}

export async function addAssignedProject(
  token: string,
  input: { title: string; description?: string; priority?: AssignedProjectPriority },
): Promise<AssignedProject> {
  return enqueue(async () => {
    const db = await loadDatabase();
    db.assignedProjects = db.assignedProjects ?? [];
    const subscriber = db.subscribers.find((item) => item.token === token && !item.revokedAt);
    if (!subscriber) throw new StoreError(403, "This reviewer link is no longer active.");

    const project = createAssignedProject(db, subscriber.name, input);
    await persist(db);
    return project;
  });
}

export async function addAssignedProjectForReviewer(
  reviewerName: string,
  input: { title: string; description?: string; priority?: AssignedProjectPriority },
): Promise<AssignedProject> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const project = createAssignedProject(db, reviewerName, input);
    await persist(db);
    return project;
  });
}

function createAssignedProject(
  db: Database,
  reviewerName: string,
  input: { title: string; description?: string; priority?: AssignedProjectPriority },
): AssignedProject {
  db.assignedProjects = db.assignedProjects ?? [];
  const project: AssignedProject = {
    id: `proj_${randomUUID().replace(/-/g, "").slice(0, 12)}`,
    title: input.title,
    ...(input.description ? { description: input.description } : {}),
    ...(input.priority ? { priority: input.priority } : {}),
    status: "PENDING",
    assignedBy: reviewerName,
    createdAt: new Date().toISOString(),
  };
  db.assignedProjects.unshift(project);
  return project;
}

export async function updateAssignedProjectStatus(
  id: string,
  status: AssignedProjectStatus,
): Promise<AssignedProject> {
  return enqueue(async () => {
    const db = await loadDatabase();
    db.assignedProjects = db.assignedProjects ?? [];
    const project = db.assignedProjects.find((item) => item.id === id);
    if (!project) throw new StoreError(404, "That assigned project no longer exists.");
    project.status = status;
    await persist(db);
    return project;
  });
}

/* -------------------------------------------------------------------------- */
/* Reviewer access & two-way approval                                          */
/* -------------------------------------------------------------------------- */

export async function getReviewerState(token: string): Promise<ReviewerWorkspaceState | null> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const subscriber = db.subscribers.find((item) => item.token === token && !item.revokedAt);
    if (!subscriber) return null;
    const now = new Date();
    db.lastReviewedAt = now.toISOString();
    db.lastReviewedBy = subscriber.name;
    await persist(db);
    return {
      checkIns: sortCheckIns(db.checkIns),
      todos: db.todos,
      assignedProjects: db.assignedProjects ?? [],
      adminName: ADMIN_NAME,
      reviewer: { id: subscriber.id, name: subscriber.name, role: subscriber.role },
      today: todayDhaka(now),
      serverNow: now.toISOString(),
    };
  });
}

export async function getReviewerStateForSession(name: string): Promise<ReviewerWorkspaceState> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const subscriber = db.subscribers.find((item) => item.name === name && !item.revokedAt);
    const now = new Date();
    db.lastReviewedAt = now.toISOString();
    db.lastReviewedBy = name;
    await persist(db);
    return {
      checkIns: sortCheckIns(db.checkIns),
      todos: db.todos,
      assignedProjects: db.assignedProjects ?? [],
      adminName: ADMIN_NAME,
      reviewer: {
        id: subscriber?.id ?? "session-reviewer",
        name,
        role: subscriber?.role ?? "Boss",
      },
      today: todayDhaka(now),
      serverNow: now.toISOString(),
    };
  });
}

export async function toggleEntryReaction(
  checkInId: string,
  entryId: string,
  key: EntryReaction["key"],
  label: string,
  by: string,
): Promise<{ checkIn: CheckIn }> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const checkIn = db.checkIns.find((item) => item.id === checkInId);
    if (!checkIn) throw new StoreError(404, "That check-in no longer exists.");
    const entry = checkIn.entries.find((item) => item.id === entryId);
    if (!entry) throw new StoreError(404, "That project entry no longer exists.");

    const current = entry.reactions ?? [];
    const alreadyReacted = current.some((reaction) => reaction.key === key && reaction.by === by);
    const reactions = alreadyReacted
      ? current.filter((reaction) => reaction.key !== key || reaction.by !== by)
      : [...current, { key, label, by, at: new Date().toISOString() }];
    const updated: CheckIn = {
      ...checkIn,
      entries: checkIn.entries.map((item) => (item.id === entryId ? { ...item, reactions } : item)),
    };
    db.checkIns[db.checkIns.indexOf(checkIn)] = updated;
    await persist(db);
    return { checkIn: updated };
  });
}

export async function respondAsReviewer(
  token: string,
  request: ReviewRespondRequest,
  authenticatedReviewer?: Pick<Subscriber, "id" | "name" | "role">,
): Promise<ReviewRespondResponse> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const subscriber = db.subscribers.find((item) => item.token === token && !item.revokedAt) ?? authenticatedReviewer;
    if (!subscriber) throw new StoreError(403, "This reviewer link is no longer active.");

    const index = db.checkIns.findIndex((checkIn) => checkIn.id === request.checkInId);
    if (index === -1) throw new StoreError(404, "That check-in no longer exists.");

    const checkIn = db.checkIns[index];
    const projectEntry = request.entryId ? checkIn.entries.find((entry) => entry.id === request.entryId) : undefined;
    if (request.entryId && !projectEntry) throw new StoreError(400, "That project entry no longer exists.");
    const projectContext = projectEntry
      ? { entryId: projectEntry.id, projectName: projectEntry.project }
      : {
          ...(request.entryId ? { entryId: request.entryId } : {}),
          ...(request.projectName ? { projectName: request.projectName } : {}),
        };
    const projectLabel = projectContext.projectName;
    const projectSuffix = projectLabel ? ` · ${projectLabel}` : "";
    const now = new Date();
    const nowIso = now.toISOString();

    let meeting: Meeting | undefined = checkIn.meeting ? { ...checkIn.meeting } : undefined;
    let notes = checkIn.notes ?? [];
    let response: ReviewerResponse;
    let activity: ActivityItem;
    const projectCount = checkIn.entries.length;

    if (request.decision === "APPROVED") {
      const pendingRequest = meeting?.rescheduleRequest;
      if (pendingRequest && pendingRequest.status === "PENDING_REVIEWER_APPROVAL") {
        // Reviewer accepts the admin's counter-proposal: move the single active date.
        const newDate = isoToDhakaDate(pendingRequest.requestedAt);
        const newTime = isoToDhakaTime(pendingRequest.requestedAt);
        if (findExactTimeConflict(collectMeetings(db.checkIns), newDate, newTime, checkIn.id)) {
          throw new StoreError(409, "This time slot is already booked.");
        }
        const history = [
          ...(meeting?.history ?? []),
          makeHistory(
            toDhakaInstant(meeting!.date, meeting!.time).toISOString(),
            pendingRequest.requestedAt,
            "RESCHEDULED",
            subscriber.name,
            nowIso,
            pendingRequest.note,
          ),
        ];
        meeting = {
          ...meeting!,
          date: newDate,
          time: newTime,
          meetingType: pendingRequest.meetingType ?? meeting!.meetingType,
          url: pendingRequest.meetingType === "IN_PERSON" ? undefined : meeting!.url,
          location:
            pendingRequest.meetingType === "IN_PERSON"
              ? pendingRequest.location
              : pendingRequest.meetingType === "ONLINE"
                ? undefined
                : meeting!.location,
          entryId: pendingRequest.entryId ?? meeting!.entryId,
          projectName: pendingRequest.projectName ?? meeting!.projectName,
          proposedAt: pendingRequest.requestedAt,
          pendingProposedAt: undefined,
          pendingNote: undefined,
          status: "APPROVED",
          history,
          rescheduleRequest: {
            ...pendingRequest,
            status: "APPROVED",
            decidedAt: nowIso,
            decidedBy: subscriber.name,
          },
        };
        response = {
          decision: "APPROVED",
          note: pendingRequest.decisionNote,
          respondedAt: nowIso,
          respondedBy: subscriber.name,
          respondedById: subscriber.id,
        };
        activity = {
          id: `act_${randomBytes(6).toString("hex")}`,
          kind: "approved",
          checkInId: checkIn.id,
          title: `${subscriber.name} approved the proposed meeting time${pendingRequest.projectName ? ` for ${pendingRequest.projectName}` : ""}`,
          detail: `${slotText(newDate, newTime)}${pendingRequest.projectName ? ` · ${pendingRequest.projectName}` : ""} — confirmed`,
          at: nowIso,
          read: false,
        };
      } else {
        response = {
          decision: "APPROVED",
          ...(request.note ? { note: request.note } : {}),
          respondedAt: nowIso,
          respondedBy: subscriber.name,
          respondedById: subscriber.id,
        };
        if (meeting) {
          meeting = {
            ...meeting,
            proposedAt: toDhakaInstant(meeting.date, meeting.time).toISOString(),
            status: "APPROVED",
          };
        }
        if (request.note) {
          notes = appendNotes(notes, makeNote(subscriber.name, "REVIEWER", request.note, nowIso, projectContext));
        }
        activity = {
          id: `act_${randomBytes(6).toString("hex")}`,
          kind: "approved",
          checkInId: checkIn.id,
          title: `${subscriber.name} approved the meeting${projectSuffix}`,
          detail: meeting
            ? `${slotText(meeting.date, meeting.time)}${projectSuffix} · ${projectCount} project${projectCount === 1 ? "" : "s"} · Avg ${averageProgress(checkIn.entries)}%`
            : `${formatDateMedium(checkIn.date)}${projectSuffix} · ${projectCount} project${projectCount === 1 ? "" : "s"} · Avg ${averageProgress(checkIn.entries)}%`,
          at: nowIso,
          read: false,
        };
      }
    } else if (request.decision === "RESCHEDULED") {
      const { suggestedDate, suggestedTime } = request;
      if (!isDateStr(suggestedDate) || !isTimeStr(suggestedTime)) {
        throw new StoreError(400, "Pick a valid date and time for the new slot.");
      }
      if (toDhakaInstant(suggestedDate, suggestedTime).getTime() <= now.getTime()) {
        throw new StoreError(400, "Pick a time in the future (Asia/Dhaka).");
      }
      if (findExactTimeConflict(collectMeetings(db.checkIns), suggestedDate, suggestedTime, checkIn.id)) {
        throw new StoreError(409, "This time slot is already booked.");
      }
      const requestedAt = toDhakaInstant(suggestedDate, suggestedTime).toISOString();
      const meetingType = request.meetingType ?? meeting?.meetingType ?? "ONLINE";
      const location =
        meetingType === "IN_PERSON" ? request.location ?? meeting?.location : undefined;
      response = {
        decision: "RESCHEDULED",
        suggestedDate,
        suggestedTime,
        ...(request.note ? { note: request.note } : {}),
        respondedAt: nowIso,
        respondedBy: subscriber.name,
        respondedById: subscriber.id,
      };
      // The active date does NOT change yet — it becomes a pending admin approval request.
      const pendingRequest: RescheduleRequest = {
        requestedAt,
        requestedBy: subscriber.name,
        ...(request.note ? { note: request.note } : {}),
        ...projectContext,
        meetingType,
        ...(location ? { location } : {}),
        status: "PENDING_ADMIN_APPROVAL",
        createdAt: nowIso,
      };
      if (meeting) {
        meeting = {
          ...meeting,
          pendingProposedAt: requestedAt,
          pendingNote: request.note,
          rescheduleRequest: pendingRequest,
        };
      } else {
        meeting = {
          date: suggestedDate,
          time: suggestedTime,
          proposedAt: requestedAt,
          pendingProposedAt: requestedAt,
          pendingNote: request.note,
          durationMin: 30,
          agenda: defaultAgenda(checkIn),
          meetingType,
          ...(location ? { location } : {}),
          ...projectContext,
          status: "PENDING",
          rescheduleRequest: pendingRequest,
        };
      }
      if (request.note) {
        notes = appendNotes(notes, makeNote(subscriber.name, "REVIEWER", request.note, nowIso, projectContext));
      }
      activity = {
        id: `act_${randomBytes(6).toString("hex")}`,
        kind: "rescheduled",
        checkInId: checkIn.id,
        title: `${subscriber.name} requested a meeting time${projectSuffix} — approval needed`,
        detail: `New date requested: ${slotText(suggestedDate, suggestedTime)}${projectSuffix}${request.note ? ` — ${truncate(request.note, 64)}` : ""}`,
        at: nowIso,
        read: false,
      };
    } else if (request.decision === "CANCELLED") {
      response = {
        decision: "CANCELLED",
        ...(request.note ? { note: request.note } : {}),
        respondedAt: nowIso,
        respondedBy: subscriber.name,
        respondedById: subscriber.id,
      };
      if (meeting) {
        const previousRequest = meeting.rescheduleRequest;
        meeting = {
          ...meeting,
          status: "CANCELLED",
          pendingProposedAt: undefined,
          pendingNote: undefined,
          ...(previousRequest &&
          (previousRequest.status === "PENDING_ADMIN_APPROVAL" ||
            previousRequest.status === "PENDING_REVIEWER_APPROVAL")
            ? {
                rescheduleRequest: {
                  ...previousRequest,
                  status: "REJECTED",
                  decidedAt: nowIso,
                  decidedBy: subscriber.name,
                  decisionNote: request.note,
                },
              }
            : {}),
        };
      }
      if (request.note) {
        notes = appendNotes(notes, makeNote(subscriber.name, "REVIEWER", request.note, nowIso, projectContext));
      }
      activity = {
        id: `act_${randomBytes(6).toString("hex")}`,
        kind: "cancelled",
        checkInId: checkIn.id,
        title: `${subscriber.name} cancelled the meeting${projectSuffix}`,
        detail: `${meeting ? `${slotText(meeting.date, meeting.time)}${projectSuffix} — ` : ""}${request.note ? truncate(request.note, 96) : "Meeting declined / cancelled"}`,
        at: nowIso,
        read: false,
      };
    } else {
      if (!request.note) throw new StoreError(400, "Write a short note before sending.");
      response = {
        decision: "NOTE",
        note: request.note,
        respondedAt: nowIso,
        respondedBy: subscriber.name,
        respondedById: subscriber.id,
      };
      notes = appendNotes(notes, makeNote(subscriber.name, "REVIEWER", request.note, nowIso, projectContext));
      activity = {
        id: `act_${randomBytes(6).toString("hex")}`,
        kind: "note",
        checkInId: checkIn.id,
        title: `${subscriber.name} left a note${projectLabel ? ` on ${projectLabel}` : ""}`,
        detail: `${projectLabel ? `${projectLabel} · ` : ""}${truncate(request.note, 96)}`,
        at: nowIso,
        read: false,
      };
    }

    const updated: CheckIn = { ...checkIn, response, meeting, notes, updatedAt: nowIso };
    db.checkIns[index] = updated;
    upsertActivity(db, activity);
    await persist(db);

    return { checkIn: updated, activity };
  });
}

/** Admin decision on a reviewer's reschedule request, or an admin counter-proposal. */
export async function respondAsAdmin(request: AdminRescheduleRequest): Promise<AdminRescheduleResponse> {
  return enqueue(async () => {
    const db = await loadDatabase();
    const index = db.checkIns.findIndex((checkIn) => checkIn.id === request.checkInId);
    if (index === -1) throw new StoreError(404, "That check-in no longer exists.");
    const checkIn = db.checkIns[index];
    const meeting = checkIn.meeting;
    const pending = meeting?.rescheduleRequest;
    if (!meeting || !pending) throw new StoreError(400, "There is no pending reschedule request for this check-in.");
    if (pending.status !== "PENDING_ADMIN_APPROVAL" && pending.status !== "PENDING_REVIEWER_APPROVAL") {
      throw new StoreError(400, "This reschedule request has already been decided.");
    }

    const now = new Date();
    const nowIso = now.toISOString();
    let updatedMeeting: Meeting = { ...meeting };
    let notes = checkIn.notes ?? [];
    let response: ReviewerResponse | undefined = checkIn.response;
    let activity: ActivityItem;

    if (request.action === "APPROVE") {
      if (pending.status !== "PENDING_ADMIN_APPROVAL") {
        throw new StoreError(400, "This proposal is waiting on the reviewer's approval.");
      }
      const confirmedAt = meeting.pendingProposedAt ?? pending.requestedAt;
      const newDate = isoToDhakaDate(confirmedAt);
      const newTime = isoToDhakaTime(confirmedAt);
      if (findExactTimeConflict(collectMeetings(db.checkIns), newDate, newTime, checkIn.id)) {
        throw new StoreError(409, "This time slot is already booked.");
      }
      const history = [
        ...(meeting.history ?? []),
        makeHistory(
          meeting.proposedAt ?? toDhakaInstant(meeting.date, meeting.time).toISOString(),
          confirmedAt,
          "RESCHEDULED",
          ADMIN_NAME,
          nowIso,
          meeting.pendingNote ?? pending.note,
        ),
      ];
      updatedMeeting = {
        ...meeting,
        date: newDate,
        time: newTime,
        meetingType: pending.meetingType ?? meeting.meetingType,
        url: pending.meetingType === "IN_PERSON" ? undefined : meeting.url,
        location:
          pending.meetingType === "IN_PERSON"
            ? pending.location
            : pending.meetingType === "ONLINE"
              ? undefined
              : meeting.location,
        entryId: pending.entryId ?? meeting.entryId,
        projectName: pending.projectName ?? meeting.projectName,
        proposedAt: confirmedAt,
        pendingProposedAt: undefined,
        pendingNote: undefined,
        status: "APPROVED",
        history,
        rescheduleRequest: { ...pending, status: "APPROVED", decidedAt: nowIso, decidedBy: ADMIN_NAME },
      };
      const confirmationNote = request.note?.trim()
        ? `${request.note.trim()} Approved new time: ${slotText(newDate, newTime)}.`
        : `Approved your proposed time: ${slotText(newDate, newTime)}.`;
      notes = appendNotes(
        notes,
        makeNote(ADMIN_NAME, "ADMIN", confirmationNote, nowIso, {
          ...(pending.entryId ? { entryId: pending.entryId } : {}),
          ...(pending.projectName ? { projectName: pending.projectName } : {}),
        }),
      );
      response = {
        decision: "APPROVED",
        note: confirmationNote,
        respondedAt: nowIso,
        respondedBy: ADMIN_NAME,
        respondedById: "admin",
      };
      activity = {
        id: `act_${randomBytes(6).toString("hex")}`,
        kind: "approved",
        checkInId: checkIn.id,
        title: `You approved the new meeting time${pending.projectName ? ` for ${pending.projectName}` : ""}`,
        detail: `${slotText(newDate, newTime)}${pending.projectName ? ` · ${pending.projectName}` : ""} — confirmed`,
        at: nowIso,
        read: true,
      };
    } else if (request.action === "REJECT") {
      const reason = request.note?.trim() || "The proposed time was declined — meeting cancelled.";
      updatedMeeting = {
        ...meeting,
        status: "CANCELLED",
        pendingProposedAt: undefined,
        pendingNote: undefined,
        rescheduleRequest: {
          ...pending,
          status: "REJECTED",
          decidedAt: nowIso,
          decidedBy: ADMIN_NAME,
          decisionNote: reason,
        },
      };
      notes = appendNotes(
        notes,
        makeNote(ADMIN_NAME, "ADMIN", reason, nowIso, {
          ...(pending.entryId ? { entryId: pending.entryId } : {}),
          ...(pending.projectName ? { projectName: pending.projectName } : {}),
        }),
      );
      response = {
        decision: "CANCELLED",
        note: reason,
        respondedAt: nowIso,
        respondedBy: ADMIN_NAME,
        respondedById: "admin",
      };
      activity = {
        id: `act_${randomBytes(6).toString("hex")}`,
        kind: "cancelled",
        checkInId: checkIn.id,
        title: `You declined the new time — meeting cancelled${pending.projectName ? ` · ${pending.projectName}` : ""}`,
        detail: `${pending.projectName ? `${pending.projectName} · ` : ""}${truncate(reason, 96)}`,
        at: nowIso,
        read: true,
      };
    } else {
      const { suggestedDate, suggestedTime } = request;
      if (!isDateStr(suggestedDate) || !isTimeStr(suggestedTime)) {
        throw new StoreError(400, "Pick a valid date and time for your counter-proposal.");
      }
      if (toDhakaInstant(suggestedDate, suggestedTime).getTime() <= now.getTime()) {
        throw new StoreError(400, "Pick a time in the future (Asia/Dhaka).");
      }
      if (findExactTimeConflict(collectMeetings(db.checkIns), suggestedDate, suggestedTime, checkIn.id)) {
        throw new StoreError(409, "This time slot is already booked.");
      }
      const requestedAt = toDhakaInstant(suggestedDate, suggestedTime).toISOString();
      updatedMeeting = {
        ...meeting,
        pendingProposedAt: requestedAt,
        pendingNote: request.note,
        rescheduleRequest: {
          requestedAt,
          requestedBy: ADMIN_NAME,
          ...(request.note ? { note: request.note } : {}),
          ...(pending.entryId ? { entryId: pending.entryId } : {}),
          ...(pending.projectName ? { projectName: pending.projectName } : {}),
          ...(pending.meetingType ? { meetingType: pending.meetingType } : {}),
          ...(pending.location ? { location: pending.location } : {}),
          status: "PENDING_REVIEWER_APPROVAL",
          createdAt: nowIso,
          countered: true,
        },
      };
      if (request.note) {
        notes = appendNotes(
          notes,
          makeNote(ADMIN_NAME, "ADMIN", request.note, nowIso, {
            ...(pending.entryId ? { entryId: pending.entryId } : {}),
            ...(pending.projectName ? { projectName: pending.projectName } : {}),
          }),
        );
      }
      response = {
        decision: "RESCHEDULED",
        suggestedDate,
        suggestedTime,
        ...(request.note ? { note: request.note } : {}),
        respondedAt: nowIso,
        respondedBy: ADMIN_NAME,
        respondedById: "admin",
      };
      activity = {
        id: `act_${randomBytes(6).toString("hex")}`,
        kind: "rescheduled",
        checkInId: checkIn.id,
        title: `You proposed a new meeting time${pending.projectName ? ` for ${pending.projectName}` : ""}`,
        detail: `${slotText(suggestedDate, suggestedTime)}${pending.projectName ? ` · ${pending.projectName}` : ""} — waiting on reviewer approval`,
        at: nowIso,
        read: true,
      };
    }

    const updated: CheckIn = { ...checkIn, meeting: updatedMeeting, notes, response, updatedAt: nowIso };
    db.checkIns[index] = updated;
    upsertActivity(db, activity);
    await persist(db);
    return { checkIn: updated, activity };
  });
}
