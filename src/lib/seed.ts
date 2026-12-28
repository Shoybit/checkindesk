import { todayDhaka } from "./date";
import type { ActivityItem, AssignedProject, CheckIn, FocusTodo, Subscriber } from "./types";

export interface Database {
  /** Dhaka date the workspace was initialized or last rolled. */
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

export function createSeedDatabase(now: Date): Database {
  return {
    seedDate: todayDhaka(now),
    checkIns: [],
    subscribers: [],
    activity: [],
    todos: [],
    assignedProjects: [],
  };
}
