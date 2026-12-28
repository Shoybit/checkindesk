import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { getAdminAuthConfig } from "./store";

export const SESSION_COOKIE = "checkindesk_admin_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export type SessionRole = "ADMIN" | "REVIEWER";

export interface SessionClaims {
  role: SessionRole;
  name: string;
}

export class AuthError extends Error {
  status: number;

  constructor(message = "Admin sign-in required.") {
    super(message);
    this.name = "AuthError";
    this.status = 401;
  }
}

function signingSecret(): string {
  return (process.env.OWNER_SECRET || process.env.SESSION_SECRET || "").trim();
}

function digits(value: string): string {
  return value.replace(/\D/g, "");
}

function equalText(a: string, b: string): boolean {
  const left = Buffer.from(a, "utf8");
  const right = Buffer.from(b, "utf8");
  return left.length === right.length && timingSafeEqual(left, right);
}

/** Hashes a password with scrypt + random 16-byte salt. */
export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const derived = scryptSync(password, salt, 64).toString("hex");
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  const [scheme, salt, hex] = stored.split(":");
  if (scheme !== "scrypt" || !salt || !hex) return false;
  const expected = Buffer.from(hex, "hex");
  if (expected.length === 0) return false;
  const actual = scryptSync(password, salt, expected.length);
  return actual.length === expected.length && timingSafeEqual(actual, expected);
}

/** Verifies a password against the persisted scrypt hash or the env password. */
export async function verifyCurrentAdminPassword(password: string): Promise<boolean> {
  if (!signingSecret() || !process.env.ADMIN_PASSWORD) return false;
  const config = await getAdminAuthConfig();
  return config.passwordHash
    ? verifyPasswordHash(password, config.passwordHash)
    : equalText(password, process.env.ADMIN_PASSWORD);
}

/** Accepts the env phone (e.g. +88017…) or its local 11-digit form (017…). */
function matchesConfiguredPhone(candidate: string, value: string | undefined): boolean {
  const configured = (value || "").trim();
  if (!configured) return false;
  const given = digits(candidate);
  const expected = digits(configured);
  if (!given) return false;
  return equalText(given, expected) || (expected.length === 13 && equalText(given, expected.slice(3)));
}

/** Verifies the admin credentials from .env or the persisted scrypt hash. */
export async function verifyAdminCredentials(phone: string, password: string): Promise<boolean> {
  const secret = signingSecret();
  if (!secret || !matchesConfiguredPhone(phone, process.env.ADMIN_PHONE)) return false;

  const config = await getAdminAuthConfig();
  if (config.passwordHash) return verifyPasswordHash(password.trim(), config.passwordHash);
  const expectedPassword = process.env.ADMIN_PASSWORD?.trim();
  return Boolean(expectedPassword && equalText(password.trim(), expectedPassword));
}

export function verifyReviewerCredentials(phone: string, password: string): boolean {
  const secret = signingSecret();
  const expectedPassword = process.env.REVIEWER_PASSWORD?.trim();
  return Boolean(
    secret &&
      expectedPassword &&
      matchesConfiguredPhone(phone, process.env.REVIEWER_PHONE) &&
      equalText(password.trim(), expectedPassword),
  );
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

function defaultSessionName(role: SessionRole): string {
  const configured = role === "ADMIN" ? process.env.ADMIN_NAME : process.env.REVIEWER_NAME;
  return configured?.trim() || (role === "ADMIN" ? "Shoyaib" : "Saifur Rana");
}

export async function createSessionToken(role: SessionRole, name = defaultSessionName(role)): Promise<string> {
  const secret = signingSecret();
  if (!secret) throw new AuthError("OWNER_SECRET is not configured on the server.");
  const config = await getAdminAuthConfig();
  const body = Buffer.from(
    JSON.stringify({
      sub: role.toLowerCase(),
      role,
      name,
      v: config.sessionVersion,
      exp: Date.now() + SESSION_TTL_MS,
    }),
    "utf8",
  ).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export async function verifySessionToken(token: string | undefined): Promise<SessionClaims | null> {
  const secret = signingSecret();
  if (!secret || !token) return null;
  const parts = token.split(".");
  if (parts.length !== 2) return null;
  const [body, signature] = parts;
  const expected = sign(body, secret);
  if (!equalText(signature, expected)) return null;

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      sub?: unknown;
      role?: unknown;
      name?: unknown;
      v?: unknown;
      exp?: unknown;
    };
    if (
      (payload.role !== "ADMIN" && payload.role !== "REVIEWER") ||
      payload.sub !== payload.role.toLowerCase() ||
      typeof payload.name !== "string" ||
      !payload.name.trim() ||
      typeof payload.exp !== "number" ||
      payload.exp <= Date.now()
    ) {
      return null;
    }
    const config = await getAdminAuthConfig();
    return payload.v === config.sessionVersion
      ? { role: payload.role, name: payload.name }
      : null;
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionClaims | null> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}

export async function hasAdminSession(): Promise<boolean> {
  return (await getSession())?.role === "ADMIN";
}

/** Throws AuthError (401) when used in an owner API route. */
export async function requireAdmin(): Promise<void> {
  if (!(await hasAdminSession())) throw new AuthError();
}

/** Throws AuthError (401) unless the session belongs to an admin or reviewer. */
export async function requireReviewerOrAdmin(): Promise<SessionClaims> {
  const session = await getSession();
  if (!session) throw new AuthError("Sign-in required.");
  return session;
}

export async function setSessionCookie(
  response: NextResponse,
  role: SessionRole,
  name = defaultSessionName(role),
): Promise<void> {
  const token = await createSessionToken(role, name);
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
}

export async function setAdminSessionCookie(response: NextResponse): Promise<void> {
  await setSessionCookie(response, "ADMIN");
}

export function clearAdminSessionCookie(response: NextResponse): void {
  response.cookies.set(SESSION_COOKIE, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: 0,
  });
}
