import "server-only";
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { loadStaffById, type StaffIdentity, type StaffSource } from "@/lib/auth/directory";

export type StaffSession = StaffIdentity;
export const STAFF_SESSION_COOKIE = "al_islah_staff_session";
const SESSION_SECONDS = 8 * 60 * 60;

type SessionPayload = {
  id: string;
  source: StaffSource;
  phone: string;
  issuedAt: number;
  expiresAt: number;
};

function sessionSecret(): string {
  const secret = process.env.STAFF_SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("Staff session secret is not configured");
  }
  return secret;
}

function sign(encoded: string): Buffer {
  return createHmac("sha256", sessionSecret()).update(`staff-session-v1.${encoded}`).digest();
}

export function createStaffSessionToken(user: StaffIdentity): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: SessionPayload = {
    id: user.id,
    source: user.source,
    phone: user.phone,
    issuedAt: now,
    expiresAt: now + SESSION_SECONDS,
  };
  const encoded = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `v1.${encoded}.${sign(encoded).toString("base64url")}`;
}

export const staffSessionCookieOptions = {
  httpOnly: true,
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: SESSION_SECONDS,
};

async function readStaffSession(token: string | undefined): Promise<StaffSession | null> {
  if (!token) return null;
  const parts = token.split(".");
  if (parts.length !== 3 || parts[0] !== "v1") return null;

  const expected = sign(parts[1]);
  const actual = Buffer.from(parts[2], "base64url");
  if (actual.length !== expected.length || !timingSafeEqual(actual, expected)) return null;

  let payload: SessionPayload;
  try {
    payload = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
  } catch {
    return null;
  }

  const now = Math.floor(Date.now() / 1000);
  if (!payload || typeof payload.id !== "string" || !payload.id
      || (payload.source !== "staff_list" && payload.source !== "remote_staff_list")
      || typeof payload.phone !== "string"
      || !/^8801[3-9]\d{8}$/.test(payload.phone)
      || !Number.isInteger(payload.issuedAt) || !Number.isInteger(payload.expiresAt)
      || payload.issuedAt > now + 60 || payload.expiresAt <= now
      || payload.expiresAt - payload.issuedAt > SESSION_SECONDS) return null;

  const person = await loadStaffById(payload.source, payload.id);
  return person?.phone === payload.phone ? person : null;
}

export async function getStaffSession(): Promise<StaffSession | null> {
  try {
    const cookieStore = await cookies();
    return await readStaffSession(cookieStore.get(STAFF_SESSION_COOKIE)?.value);
  } catch {
    return null;
  }
}

export async function requireStaffSession(): Promise<StaffSession> {
  const session = await getStaffSession();
  if (!session) throw new Error("Unauthorized");
  return session;
}
