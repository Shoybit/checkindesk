import type { CheckIn, CheckInEntry, Subscriber } from "./types";

export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(" ");
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return "?";
  return words
    .slice(0, 2)
    .map((word) => word[0]?.toUpperCase() ?? "")
    .join("");
}

export function uid(prefix = "id"): string {
  const random =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().replace(/-/g, "")
      : Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `${prefix}_${random.slice(0, 12)}`;
}

/** Normalize a user-typed URL. Returns undefined for values that cannot be a web link. */
export function normalizeUrl(raw?: string | null): string | undefined {
  const value = raw?.trim();
  if (!value) return undefined;
  const candidate = /^https?:\/\//i.test(value) ? value : /^[\w-]+(\.[\w-]+)+([/?#].*)?$/i.test(value) ? `https://${value}` : null;
  if (!candidate) return undefined;
  try {
    const url = new URL(candidate);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

export type MeetingProvider = "meet" | "zoom" | "teams" | "link";

export function providerFromUrl(url?: string): MeetingProvider {
  const value = (url ?? "").toLowerCase();
  if (value.includes("meet.google.")) return "meet";
  if (value.includes("zoom.")) return "zoom";
  if (value.includes("teams.microsoft.") || value.includes("teams.live.")) return "teams";
  return "link";
}

export function providerLabel(provider: MeetingProvider): string {
  switch (provider) {
    case "meet":
      return "Join Google Meet";
    case "zoom":
      return "Join Zoom Meeting";
    case "teams":
      return "Join Microsoft Teams";
    default:
      return "Join meeting";
  }
}

export function providerShortLabel(provider: MeetingProvider): string {
  switch (provider) {
    case "meet":
      return "Join Meet";
    case "zoom":
      return "Join Zoom";
    case "teams":
      return "Join Teams";
    default:
      return "Join call";
  }
}

export function averageProgress(entries: Pick<CheckInEntry, "progress">[]): number {
  if (entries.length === 0) return 0;
  const total = entries.reduce((sum, entry) => sum + (Number.isFinite(entry.progress) ? entry.progress : 0), 0);
  return Math.round(total / entries.length);
}

/** A check-in needs reviewer sign-off until it has an approval or a reschedule. */
export function needsReview(checkIn: CheckIn): boolean {
  return !checkIn.response || checkIn.response.decision === "NOTE";
}

export function countActiveSubs(subscribers: Subscriber[]): number {
  return subscribers.filter((subscriber) => !subscriber.revokedAt).length;
}

export function sortCheckIns(checkIns: CheckIn[]): CheckIn[] {
  return [...checkIns].sort((a, b) => {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return a.createdAt < b.createdAt ? 1 : -1;
  });
}

export async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // Fall through to the legacy path below (e.g. insecure origins or denied permission).
  }
  try {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.setAttribute("readonly", "");
    textarea.style.position = "fixed";
    textarea.style.left = "-9999px";
    textarea.style.top = "0";
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand("copy");
    textarea.remove();
    return ok;
  } catch {
    return false;
  }
}

export function clampProgress(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.max(0, Math.min(100, Math.round(value)));
}
