// Session lifetime and writes are shared by sign-in, revocation and daily expiry.
import { randomBytes } from "node:crypto";
import { sql } from "../db.ts";
import { sha256 } from "../lib/ids.ts";

export const SESSION_DAYS = 30;

export async function createSession(userId: number, userAgent: string | undefined, binding: string): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await sql`INSERT INTO admin_sessions (id_hash, user_id, csrf_token, expires_at, user_agent, auth_method, auth_binding)
            VALUES (${sha256(token)}, ${userId}, ${randomBytes(18).toString("base64url")}, ${new Date(Date.now() + SESSION_DAYS * 86400_000)}, ${userAgent?.slice(0, 300) ?? null},
                    'password', ${binding})`;
  return token;
}

export async function deleteSession(hash: string) {
  await sql`DELETE FROM admin_sessions WHERE id_hash = ${hash}`;
}

export async function pruneExpiredSessions(now: Date): Promise<number> {
  const expired = await sql`DELETE FROM admin_sessions WHERE expires_at <= ${now}`;
  return expired.count;
}
