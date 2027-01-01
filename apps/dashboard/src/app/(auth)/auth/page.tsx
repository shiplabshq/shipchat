"use client";

import { reportCaughtError as observeCaughtError } from "@repo/core/diagnostics";
import { Icon as UiIcon } from "@repo/ui/icons";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn, signUp } from "@/lib/auth-client";
import { needsTwoFactor } from "@/lib/account-security";
import { useToast } from "@/components/toast";
import { useI18n, interpolate } from "@/components/i18n-provider";
import { useAuthContext } from "../providers";
import { AuthShell } from "@/components/auth-shell";
import { Button } from "@/components/ui/button";
import { isNetworkError } from "@/lib/api";
import { getApiBaseUrl } from "@/lib/api/client";
import { getApiOrigin } from "@/lib/api/urls";
import {
  clearZeroAuthAttempt,
  markZeroAuthAttempt,
  readZeroAuthAttempt,
  resolveZeroAuthLogin,
  type ZeroAuthDecision,
} from "@/lib/zero-auth";
import {
  buildAuthPageHref,
  emailVerificationHref,
  buildDesktopAuthorizeUrl,
  getPostAuthRedirect,
  preparePkceFlow,
  startDesktopCloudAuth,
} from "@/lib/cloud-auth";
import {
  TruHuddleAuthClient,
  type AuthMode,
} from "@/components/truhuddle/sandbox/auth-client";
import { signUpNext } from "../register/signup-next";


export default function LoginPage() {
  return (
    <Suspense fallback={
      <AuthShell footer>
        <div className="flex justify-center py-8"><UiIcon name="spinner" className="size-6 animate-spin text-muted-foreground" /></div>
      </AuthShell>
    }>
      <LoginPageInner />
    </Suspense>
  );
}

function LoginPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { t } = useI18n();
  const { authMode, cloudAuthUrl, remoteInstance } = useAuthContext();

  const isDesktop = typeof window !== "undefined" && !!window.desktop?.isDesktop;
  const handleBack = remoteInstance ? () => { window.location.href = "/settings?tab=instance"; }
    : isDesktop ? () => { void window.desktop?.reset?.(); } : undefined;

  const [authView, setAuthView] = useState<AuthMode>(
    searchParams.get("mode") === "signup" ? "signup" : "login",
  );
  const [authError, setAuthError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const callbackError = searchParams.get("error");

  const postLoginUrl = getPostAuthRedirect(searchParams);

  function completeSignIn(data: unknown) {
    if (needsTwoFactor(data)) {
      router.push(buildAuthPageHref("/two-factor", searchParams));
      return;
    }
    // Full navigation (not router.push) so the Set-Cookie from sign-in is
    // present on the next SSR layout getSession() — otherwise / bounces
    // back to /login with a still-empty cookie jar.
    window.location.href = postLoginUrl || "/";
  }

  // Zero-auth mode has no form — the page exists only to bounce the browser at
  // desktop-login. Decide that BEFORE navigating, so a browser the server will
  // never mint a session for is told why instead of being sent to its own
  // loopback address (#484).
  const zeroAuth = useMemo<ZeroAuthDecision>(() => {
    if (authMode !== "none") return { action: "wait" };
    return resolveZeroAuthLogin({
      pageOrigin: typeof window !== "undefined" ? window.location.origin : undefined,
      // The same base every other API call uses: correct under the single-port
      // proxy and on the desktop's dynamic port, both of which a target-table
      // lookup of window.location gets wrong.
      apiBaseUrl: getApiBaseUrl(),
      attemptedAt: readZeroAuthAttempt(),
      now: Date.now(),
    });
  }, [authMode]);

  useEffect(() => {
    if (zeroAuth.action !== "redirect") return;
    markZeroAuthAttempt(Date.now());
    window.location.href = zeroAuth.url;
  }, [zeroAuth]);

  async function handleLocalLogin(email: string, password: string) {
    setAuthError(null);
    try {
      const result = await signIn.email({ email, password });
      if (result.error) {
        const err = result.error;
        if (err.code === "EMAIL_NOT_VERIFIED" || err.message?.toLowerCase().includes("verify")) {
          router.push(emailVerificationHref(email, searchParams));
          return;
        }
        const message = err.message ?? t.auth.errors.invalidCredentials;
        setAuthError(message);
        toast("error", message);
        return;
      }
      completeSignIn(result.data);
    } catch (err) {
      observeCaughtError(err, "dashboard/app/(auth)/auth/page");
      const message = isNetworkError(err) ? t.auth.errors.serverUnreachable : t.auth.errors.generic;
      setAuthError(message);
      toast("error", message);
    }
  }

  async function handleLocalSignup(values: {
    firstName: string;
    lastName: string;
    accountType: "ORGANIZATION" | "INDIVIDUAL";
    organizationName: string;
    email: string;
    password: string;
  }) {
    setAuthError(null);
    try {
      const name = `${values.firstName} ${values.lastName}`.trim();
      const result = await signUp.email({
        name,
        email: values.email,
        password: values.password,
      });
      const next = signUpNext(result, {
        email: values.email,
        postLoginUrl,
        authParams: searchParams,
      });
      if (next.kind === "error") {
        const message = next.message ?? t.auth.errors.createFailed;
        setAuthError(message);
        toast("error", message);
        return;
      }
      if (next.kind === "verify") {
        router.push(next.href);
        return;
      }
      window.location.href = next.href;
    } catch (err) {
      observeCaughtError(err, "dashboard/app/(auth)/auth/page");
      const message = isNetworkError(err) ? t.auth.errors.serverUnreachable : t.auth.errors.generic;
      setAuthError(message);
      toast("error", message);
    }
  }

  async function handleCloudSignIn(callbackUrl: string) {
    if (!isDesktop || !window.desktop?.onboarding) {
      // Mint + stash a fresh PKCE verifier so cloud-callback can finish
      // a PKCE exchange instead of accepting a bearer code.
      const { state, codeChallenge } = await preparePkceFlow();
      const cloudLoginUrl = buildDesktopAuthorizeUrl({
        cloudAuthUrl,
        callbackUrl,
        state,
        codeChallenge,
      });
      window.location.href = cloudLoginUrl;
      return;
    }

    setLoading(true);
    try {
      const result = await startDesktopCloudAuth({ desktop: window.desktop });
      if (!result.ok) {
        toast("error", result.reason === "start_failed"
          ? "Could not start cloud authentication."
          : "Authentication failed. Please try again.");
        return;
      }
    } finally {
      setLoading(false);
    }
  }

  /* ── Zero-auth mode (desktop): auto-redirect to create session ── */
  if (authMode === "none") {
    if (zeroAuth.action === "explain") {
      const pageOrigin = typeof window !== "undefined" ? window.location.origin : "";
      return (
        <AuthShell footer onBack={handleBack}>
          <div className="text-center">
            <h1 className="text-xl font-semibold tracking-tight text-foreground">
              {t.auth.zeroAuth.title}
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              {zeroAuth.reason === "remote_browser"
                ? interpolate(t.auth.zeroAuth.remoteBrowser, { origin: pageOrigin })
                : t.auth.zeroAuth.refused}
            </p>
          </div>

          <div className="mt-6 rounded-xl border border-warning-border bg-warning-bg p-4 text-start">
            <p className="text-sm text-warning">{t.auth.zeroAuth.remedy}</p>
            <code
              dir="ltr"
              className="mt-2 block rounded-md bg-background/60 px-2 py-1.5 font-mono text-xs text-foreground"
            >
              OPENSHIP_AUTH_MODE=local
            </code>
            <p className="mt-2 text-sm text-warning">{t.auth.zeroAuth.remedyAdmin}</p>
          </div>

          <Button
            variant="outline"
            className="mt-4 w-full"
            onClick={() => {
              clearZeroAuthAttempt();
              window.location.reload();
            }}
          >
            {t.auth.zeroAuth.retry}
          </Button>
        </AuthShell>
      );
    }
    // Redirecting (see the effect above) — or server-rendering, where there's no
    // origin to judge yet.
    return (
      <AuthShell footer>
        <div className="flex items-center justify-center py-8">
          <UiIcon name="spinner" className="size-6 animate-spin text-muted-foreground" />
        </div>
      </AuthShell>
    );
  }

  /* ── Cloud mode (desktop): redirect to OpenShip Cloud for all auth ── */
  if (authMode === "cloud") {
    const apiUrl = getApiOrigin(typeof window !== "undefined" ? window.location.origin : undefined);
    const callbackUrl = `${apiUrl}/api/auth/cloud-callback`;
    // The actual cloud-authorize URL is built inside handleCloudSignIn so
    // PKCE state can be minted + stashed in localStorage just before the
    // redirect (must happen in a click handler, not render).

    return (
      <AuthShell footer onBack={handleBack}>
        <div className="mb-6 text-center">
          <h1 className="text-xl font-semibold tracking-tight text-foreground">
            {t.auth.login.title}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign in with your OpenShip account to continue.
          </p>
        </div>

        {callbackError && (
          <div className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">
            {callbackError === "missing_code"
              ? "Authentication was cancelled."
              : callbackError === "missing_state"
                ? "Authentication request expired. Please try again."
                : "Authentication failed. Please try again."}
          </div>
        )}

        <Button
          className="w-full"
          size="lg"
          disabled={loading}
          onClick={() => { void handleCloudSignIn(callbackUrl); }}
        >
          {loading ? <UiIcon name="spinner" className="me-2 size-4 animate-spin" /> : <UiIcon name="external-link" className="me-2 size-4" />}
          {loading ? "Opening OpenShip Cloud..." : "Sign in with OpenShip"}
        </Button>
      </AuthShell>
    );
  }

  /* ── Local mode: name → workspace/agent → email+agree → OTP → password ── */
  return (
    <TruHuddleAuthClient
      mode={authView}
      onModeChange={(next) => {
        setAuthView(next);
        setAuthError(null);
        // history.replaceState — router.replace remounts this page under
        // Suspense and resets NAME→ORGANIZATION→EMAIL mid-flow.
        const params = new URLSearchParams(searchParams.toString());
        if (next === "signup") params.set("mode", "signup");
        else params.delete("mode");
        const query = params.toString();
        window.history.replaceState(null, "", query ? `/auth?${query}` : "/auth");
      }}
      onLogin={handleLocalLogin}
      onSignup={handleLocalSignup}
      error={authError ?? (callbackError
        ? callbackError === "missing_code"
          ? "Authentication was cancelled."
          : callbackError === "missing_state"
            ? "Authentication request expired. Please try again."
            : "Authentication failed. Please try again."
        : null)}
    />
  );
}
