import "server-only";
import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { NO_API, NO_API_DEPLOYMENT_INFO } from "./no-api";

/**
 * Stands in for the API while DASHBOARD_NO_API=true (development only).
 * Accounts and sessions live in apps/dashboard/data/, which git ignores.
 * Delete this file and the flag once the real API handles sign-in.
 */
export const LOCAL_API = NO_API;

type User = {
  id: string; name: string; email: string; emailVerified: boolean; image: null;
  createdAt: string; updatedAt: string; role: string;
};
type Account = { user: User; salt: string; hash: string };
type Session = {
  id: string; userId: string; token: string; expiresAt: string;
  createdAt: string; updatedAt: string; activeOrganizationId: string;
};
type Store = { accounts: Account[]; sessions: Session[] };
type SessionData = { session: Session; user: User };

const FILE = path.join(process.cwd(), "data", "local-accounts.json");
const COOKIE = "shipchat.session_token";
const SOCIAL_NAMES = new Map([["google", "Google"], ["discord", "Discord"], ["github", "GitHub"], ["twitter", "X"]]);
const WEEK = 7 * 24 * 60 * 60;

function load(): Store {
  return existsSync(FILE) ? (JSON.parse(readFileSync(FILE, "utf8")) as Store) : { accounts: [], sessions: [] };
}
function save(store: Store) {
  mkdirSync(path.dirname(FILE), { recursive: true });
  writeFileSync(`${FILE}.tmp`, JSON.stringify(store, null, 2), { mode: 0o600 });
  renameSync(`${FILE}.tmp`, FILE);
}

const hashPassword = (password: string, salt: string) => scryptSync(password, salt, 64);
const json = (body: unknown, status = 200, headers?: HeadersInit) => Response.json(body, { status, headers });
const fail = (status: number, code: string, message: string) => json({ code, message }, status);
const cookie = (token: string, maxAge: number) =>
  ({ "Set-Cookie": `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}` });
const organization = (user: User) => ({
  id: `org_${user.id}`, name: `${user.name}'s workspace`, slug: `org-${user.id}`, logo: null, metadata: null, createdAt: user.createdAt,
});

function sessionForToken(store: Store, token: string | undefined): SessionData | null {
  if (!token) return null;
  const session = store.sessions.find((s) => s.token === token && Date.parse(s.expiresAt) > Date.now());
  const user = session && store.accounts.find((a) => a.user.id === session.userId)?.user;
  return session && user ? { session, user } : null;
}

function currentSession(req: Request, store: Store) {
  const token = new RegExp(`(?:^|;\\s*)${COOKIE.replace(".", "\\.")}=([^;]+)`).exec(req.headers.get("cookie") ?? "")?.[1];
  return sessionForToken(store, token);
}

/** SSR session lookup — no HTTP hop when DASHBOARD_NO_API is on. */
export async function getLocalSession(): Promise<SessionData | null> {
  const token = (await cookies()).get(COOKIE)?.value;
  return sessionForToken(load(), token);
}

function startSession(store: Store, user: User) {
  const now = new Date();
  const session: Session = {
    id: randomBytes(12).toString("hex"), userId: user.id, token: randomBytes(32).toString("hex"),
    createdAt: now.toISOString(), updatedAt: now.toISOString(),
    expiresAt: new Date(now.getTime() + WEEK * 1000).toISOString(),
    activeOrganizationId: `org_${user.id}`,
  };
  store.sessions = [...store.sessions.filter((s) => Date.parse(s.expiresAt) > now.getTime()), session];
  save(store);
  return json({ redirect: false, token: session.token, user }, 200, cookie(session.token, WEEK));
}

export async function handleLocalApi(req: Request, segments: string[]): Promise<Response> {
  const route = `${req.method} ${segments.join("/").replace(/^api\//, "")}`;
  const store = load();

  if (route === "GET health" || route === "GET health/env") {
    return route === "GET health" ? json({ ok: true }) : json(NO_API_DEPLOYMENT_INFO);
  }

  if (route === "POST auth/sign-up/email" || route === "POST auth/sign-in/email") {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
    const password = typeof body?.password === "string" ? body.password : "";
    const account = store.accounts.find((a) => a.user.email === email);

    if (route.includes("sign-in")) {
      if (!account) return fail(401, "INVALID_EMAIL_OR_PASSWORD", "Invalid email or password");
      const expected = Buffer.from(account.hash, "hex");
      const actual = hashPassword(password, account.salt);
      const valid = expected.length === actual.length && timingSafeEqual(actual, expected);
      return valid ? startSession(store, account.user) : fail(401, "INVALID_EMAIL_OR_PASSWORD", "Invalid email or password");
    }
    const name = typeof body?.name === "string" ? body.name.trim() : "";
    if (!name || !/^\S+@\S+\.\S+$/.test(email)) return fail(400, "INVALID_DETAILS", "Enter your name and a valid email");
    if (password.length < 8 || password.length > 128) return fail(400, "INVALID_PASSWORD", "Use 8 to 128 characters for your password");
    if (account) return fail(422, "USER_ALREADY_EXISTS", "That email already has an account. Sign in instead.");
    const now = new Date().toISOString();
    const user: User = {
      id: randomBytes(12).toString("hex"), name, email, emailVerified: true, image: null, createdAt: now, updatedAt: now,
      role: "admin",
    };
    const salt = randomBytes(16).toString("hex");
    store.accounts.push({ user, salt, hash: hashPassword(password, salt).toString("hex") });
    return startSession(store, user);
  }

  if (route === "POST auth/sign-in/social") {
    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    const name = SOCIAL_NAMES.get(String(body?.provider)) ?? "This sign-in option";
    return fail(400, "NOT_AVAILABLE", `${name} isn't available yet — email sign-in works for now`);
  }

  if (
    route === "POST email-otp/send-verification-otp" ||
    route === "POST auth/forget-password" ||
    route === "POST auth/reset-password" ||
    route === "POST auth/send-verification-email"
  ) {
    return fail(400, "NOT_AVAILABLE", "Password reset isn't available yet — create an account with email for now");
  }

  const current = currentSession(req, store);
  if (route === "GET auth/get-session") return json(current);
  if (route === "POST auth/sign-out") {
    if (current) save({ ...store, sessions: store.sessions.filter((s) => s.token !== current.session.token) });
    return json({ success: true }, 200, cookie("", 0));
  }
  if (!current) return fail(route.includes(" auth/") ? 400 : 401, "NOT_AVAILABLE", "This isn't available yet");

  if (route === "GET auth/organization/list") return json([organization(current.user)]);
  if (route === "POST auth/organization/set-active") return json(organization(current.user));
  if (route === "GET auth/organization/get-full-organization")
    return json({
      ...organization(current.user), invitations: [],
      members: [{ id: `member_${current.user.id}`, organizationId: `org_${current.user.id}`, userId: current.user.id, role: "owner", createdAt: current.user.createdAt, user: current.user }],
    });

  console.info(`[local-api] not available: ${route}`);
  return fail(404, "NOT_AVAILABLE", "This isn't available yet");
}
