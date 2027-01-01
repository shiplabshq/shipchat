/**
 * Same-origin email auth against the dashboard local-api stub.
 *
 * Do not use better-auth's client here while DASHBOARD_NO_API is on — that
 * client still targets a split API host and surfaces "couldn't reach API".
 * Rewrites send `/api/auth/*` → `/api/proxy/api/auth/*` → handleLocalApi.
 */

export type LocalAuthSuccess = {
  ok: true;
  token: string;
  user: { id: string; name: string; email: string };
};

export type LocalAuthFailure = {
  ok: false;
  status: number;
  code?: string;
  message: string;
};

export type LocalAuthResult = LocalAuthSuccess | LocalAuthFailure;

async function postAuth(
  path: "sign-in/email" | "sign-up/email",
  body: Record<string, string>,
): Promise<LocalAuthResult> {
  let res: Response;
  try {
    res = await fetch(`/api/auth/${path}`, {
      method: "POST",
      credentials: "include",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return {
      ok: false,
      status: 0,
      code: "NETWORK",
      message: "Could not reach the auth service. Refresh and try again.",
    };
  }

  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    return {
      ok: false,
      status: res.status,
      code: typeof data?.code === "string" ? data.code : undefined,
      message:
        typeof data?.message === "string"
          ? data.message
          : res.status >= 500
            ? "Auth service error. Try again."
            : "Could not complete authentication.",
    };
  }

  const token = typeof data?.token === "string" ? data.token : "";
  const user = data?.user as LocalAuthSuccess["user"] | undefined;
  if (!token || !user?.email) {
    return {
      ok: false,
      status: res.status,
      code: "NO_SESSION",
      message: "Signed in, but no session was returned.",
    };
  }

  return { ok: true, token, user };
}

export function localSignIn(email: string, password: string) {
  return postAuth("sign-in/email", { email, password });
}

export function localSignUp(name: string, email: string, password: string) {
  return postAuth("sign-up/email", { name, email, password });
}
