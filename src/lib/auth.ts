import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import type { NextResponse } from "next/server";
import { getAdminAuthConfig } from "./store";

export const SESSION_COOKIE = "checkindesk_admin_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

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
function matchesConfiguredPhone(candidate: string): boolean {
  const configured = (process.env.ADMIN_PHONE || "").trim();
  if (!configured) return false;
  const given = digits(candidate);
  const expected = digits(configured);
  if (!given) return false;
  return equalText(given, expected) || (expected.length === 13 && equalText(given, expected.slice(3)));
}

/** Verifies the admin credentials from .env or the persisted scrypt hash. */
export async function verifyAdminCredentials(phone: string, password: string): Promise<boolean> {
  const secret = signingSecret();
  if (!secret || !process.env.ADMIN_PASSWORD) return false;
  if (!matchesConfiguredPhone(phone)) return false;

  const config = await getAdminAuthConfig();
  if (config.passwordHash) return verifyPasswordHash(password, config.passwordHash);
  return equalText(password, process.env.ADMIN_PASSWORD);
}

function sign(payload: string, secret: string): string {
  return createHmac("sha256", secret).update(payload).digest("base64url");
}

export async function createSessionToken(): Promise<string> {
  const secret = signingSecret();
  if (!secret) throw new AuthError("OWNER_SECRET is not configured on the server.");
  const config = await getAdminAuthConfig();
  const body = Buffer.from(
    JSON.stringify({ sub: "admin", v: config.sessionVersion, exp: Date.now() + SESSION_TTL_MS }),
    "utf8",
  ).toString("base64url");
  return `${body}.${sign(body, secret)}`;
}

export async function verifySessionToken(token: string | undefined): Promise<boolean> {
  const secret = signingSecret();
  if (!secret || !token) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [body, signature] = parts;
  const expected = sign(body, secret);
  if (!equalText(signature, expected)) return false;

  try {
    const payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as {
      sub?: unknown;
      v?: unknown;
      exp?: unknown;
    };
    if (payload.sub !== "admin" || typeof payload.exp !== "number" || payload.exp <= Date.now()) return false;
    const config = await getAdminAuthConfig();
    return payload.v === config.sessionVersion;
  } catch {
    return false;
  }
}

export async function hasAdminSession(): Promise<boolean> {
  const store = await cookies();
  return verifySessionToken(store.get(SESSION_COOKIE)?.value);
}

/** Throws AuthError (401) when used in an owner API route. */
export async function requireAdmin(): Promise<void> {
  if (!(await hasAdminSession())) throw new AuthError();
}

export async function setAdminSessionCookie(response: NextResponse): Promise<void> {
  const token = await createSessionToken();
  response.cookies.set(SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.COOKIE_SECURE === "true",
    path: "/",
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  });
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
