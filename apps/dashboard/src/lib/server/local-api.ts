import "server-only";
import {
  createHmac,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from "node:crypto";
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import { NO_API, NO_API_DEPLOYMENT_INFO } from "./no-api";

/**
 * Stands in for the API while DASHBOARD_NO_API=true.
 * Session + account store are carried in signed HttpOnly cookies so signup
 * and login work on serverless hosts (Vercel) without a shared filesystem.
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

const FILE = process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
  ? path.join("/tmp", "shipchat-local-accounts.json")
  : path.join(process.cwd(), "data", "local-accounts.json");
const SESSION_COOKIE = "shipchat.session_token";
const STORE_COOKIE = "shipchat.local_store";
const SESSION_DATA_COOKIE = "shipchat.session_data";
const SECRET =
  process.env.SHIPCHAT_LOCAL_AUTH_SECRET ||
  process.env.BETTER_AUTH_SECRET ||
  process.env.AUTH_SECRET ||
  "shipchat-local-dev-secret";
const SOCIAL_NAMES = new Map([["google", "Google"], ["discord", "Discord"], ["github", "GitHub"], ["twitter", "X"]]);
const WEEK = 7 * 24 * 60 * 60;
let memoryStore: Store = { accounts: [], sessions: [] };

function b64url(buf: Buffer | string) {
  return Buffer.from(buf).toString("base64url");
}
function sign(payload: string) {
  return createHmac("sha256", SECRET).update(payload).digest("base64url");
}
function seal(value: unknown): string {
  const payload = b64url(JSON.stringify(value));
  return `${payload}.${sign(payload)}`;
}
function open<T>(raw: string | undefined | null): T | null {
  if (!raw) return null;
  const i = raw.lastIndexOf(".");
  if (i <= 0) return null;
  const payload = raw.slice(0, i);
  const mac = raw.slice(i + 1);
  const expected = sign(payload);
  try {
    const a = Buffer.from(mac);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    return JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

function readCookie(header: string | null, name: string) {
  return new RegExp(`(?:^|;\\s*)${name.replace(/\./g, "\\.")}=([^;]+)`).exec(header ?? "")?.[1];
}

function loadFromDisk(): Store | null {
  try {
    if (existsSync(FILE)) return JSON.parse(readFileSync(FILE, "utf8")) as Store;
  } catch {
    /* ignore */
  }
  return null;
}

function load(req?: Request): Store {
  const fromCookie = open<Store>(readCookie(req?.headers.get("cookie") ?? null, STORE_COOKIE));
  if (fromCookie?.accounts) {
    memoryStore = fromCookie;
    return memoryStore;
  }
  const fromDisk = loadFromDisk();
  if (fromDisk) memoryStore = fromDisk;
  return memoryStore;
}

function persistDisk(store: Store) {
  try {
    mkdirSync(path.dirname(FILE), { recursive: true });
    writeFileSync(`${FILE}.tmp`, JSON.stringify(store, null, 2), { mode: 0o600 });
    renameSync(`${FILE}.tmp`, FILE);
  } catch {
    /* read-only host */
  }
}

function cookieAttrs(maxAge: number) {
  const secure = process.env.VERCEL ? "; Secure" : "";
  return `Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

function authCookies(store: Store, session: SessionData | null, maxAge = WEEK): Headers {
  const headers = new Headers();
  headers.append("Set-Cookie", `${STORE_COOKIE}=${seal(store)}; ${cookieAttrs(maxAge)}`);
  if (session) {
    headers.append("Set-Cookie", `${SESSION_COOKIE}=${session.session.token}; ${cookieAttrs(maxAge)}`);
    headers.append("Set-Cookie", `${SESSION_DATA_COOKIE}=${seal(session)}; ${cookieAttrs(maxAge)}`);
  } else {
    headers.append("Set-Cookie", `${SESSION_COOKIE}=; ${cookieAttrs(0)}`);
    headers.append("Set-Cookie", `${SESSION_DATA_COOKIE}=; ${cookieAttrs(0)}`);
  }
  return headers;
}

const hashPassword = (password: string, salt: string) => scryptSync(password, salt, 64);
const json = (body: unknown, status = 200, headers?: HeadersInit) => Response.json(body, { status, headers });
const fail = (status: number, code: string, message: string) => json({ code, message }, status);
const organization = (user: User) => ({
  id: `org_${user.id}`, name: `${user.name}'s workspace`, slug: `org-${user.id}`, logo: null, metadata: null, createdAt: user.createdAt,
});

function sessionFromRequest(req: Request, store: Store): SessionData | null {
  const sealed = open<SessionData>(readCookie(req.headers.get("cookie"), SESSION_DATA_COOKIE));
  if (sealed?.session && sealed.user && Date.parse(sealed.session.expiresAt) > Date.now()) {
    return sealed;
  }
  const token = readCookie(req.headers.get("cookie"), SESSION_COOKIE);
  if (!token) return null;
  const session = store.sessions.find((s) => s.token === token && Date.parse(s.expiresAt) > Date.now());
  const user = session && store.accounts.find((a) => a.user.id === session.userId)?.user;
  return session && user ? { session, user } : null;
}

/** SSR session lookup — cookie-first so Vercel instances agree. */
export async function getLocalSession(): Promise<SessionData | null> {
  const jar = await cookies();
  const sealed = open<SessionData>(jar.get(SESSION_DATA_COOKIE)?.value);
  if (sealed?.session && sealed.user && Date.parse(sealed.session.expiresAt) > Date.now()) {
    return sealed;
  }
  const token = jar.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  const store = open<Store>(jar.get(STORE_COOKIE)?.value) ?? load();
  const session = store.sessions.find((s) => s.token === token && Date.parse(s.expiresAt) > Date.now());
  const user = session && store.accounts.find((a) => a.user.id === session.userId)?.user;
  return session && user ? { session, user } : null;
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
  memoryStore = store;
  persistDisk(store);
  const data = { session, user };
  return json({ redirect: false, token: session.token, user }, 200, authCookies(store, data));
}

export async function handleLocalApi(req: Request, segments: string[]): Promise<Response> {
  const route = `${req.method} ${segments.join("/").replace(/^api\//, "")}`;
  const store = load(req);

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

  const current = sessionFromRequest(req, store);
  if (route === "GET auth/get-session") return json(current);
  if (route === "POST auth/sign-out") {
    if (current) {
      store.sessions = store.sessions.filter((s) => s.token !== current.session.token);
      memoryStore = store;
      persistDisk(store);
    }
    return json({ success: true }, 200, authCookies(store, null, 0));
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
