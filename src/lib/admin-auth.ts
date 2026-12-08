import { cookies } from "next/headers";
import { createHmac, timingSafeEqual } from "node:crypto";

export const ADMIN_COOKIE = "rb_admin_session";
const SESSION_SECONDS = 7 * 24 * 60 * 60;

function signature(timestamp: string, password: string): string {
  return createHmac("sha256", password).update(timestamp).digest("hex");
}

export function passwordMatches(candidate: string): boolean {
  const expected = process.env.ADMIN_PASSWORD;
  if (!expected || !candidate || candidate.length > 256) return false;
  const left = Buffer.from(candidate);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function createAdminSession(): string {
  const password = process.env.ADMIN_PASSWORD;
  if (!password) throw new Error("ADMIN_PASSWORD is not configured.");
  const timestamp = Math.floor(Date.now() / 1000).toString();
  return `${timestamp}.${signature(timestamp, password)}`;
}

function verifySession(value: string | undefined): boolean {
  const password = process.env.ADMIN_PASSWORD;
  if (!password || !value) return false;
  const [timestamp, received] = value.split(".");
  if (!timestamp || !received || !/^\d+$/.test(timestamp)) return false;
  const issuedAt = Number(timestamp);
  const now = Math.floor(Date.now() / 1000);
  if (!Number.isSafeInteger(issuedAt) || issuedAt > now + 60 || now - issuedAt > SESSION_SECONDS) return false;
  const expected = signature(timestamp, password);
  const left = Buffer.from(received);
  const right = Buffer.from(expected);
  return left.length === right.length && timingSafeEqual(left, right);
}

export async function isAdminAuthenticated(): Promise<boolean> {
  const store = await cookies();
  return verifySession(store.get(ADMIN_COOKIE)?.value);
}

export const ADMIN_SESSION_MAX_AGE = SESSION_SECONDS;