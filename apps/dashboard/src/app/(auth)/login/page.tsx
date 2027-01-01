"use client";

import { reportCaughtError as observeCaughtError } from "@repo/core/diagnostics";
import { Icon as UiIcon } from "@repo/ui/icons";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { signIn, signUp } from "@/lib/auth-client";
import { needsTwoFactor, passkeysSupported } from "@/lib/account-security";
import { useToast } from "@/components/toast";
import { useI18n, interpolate } from "@/components/i18n-provider";
import { useAuthContext } from "../providers";
import { AuthShell } from "@/components/auth-shell";
import { OAuthButtons } from "@/components/oauth-buttons";
import { Button } from "@/components/ui/button";
import { ButtonWithLoader } from "@/components/ui/button-with-loader";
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
  const { authMode, cloudAuthUrl, selfHosted, authProviders, remoteInstance } = useAuthContext();

  const isDesktop = typeof window !== "undefined" && !!window.desktop?.isDesktop;
  const handleBack = remoteInstance ? () => { window.location.href = "/settings?tab=instance"; }
    : isDesktop ? () => { void window.desktop?.reset?.(); } : undefined;

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [authView, setAuthView] = useState<AuthMode>(
    searchParams.get("mode") === "signup" ? "signup" : "login",
  );
  const [passwordStep, setPasswordStep] = useState(false);
  const [signupEmailStep, setSignupEmailStep] = useState(false);
  const [loading, setLoading] = useState(false);
  const [passkeySupported, setPasskeySupported] = useState(false);

  const callbackError = searchParams.get("error");

  const postLoginUrl = getPostAuthRedirect(searchParams);

  useEffect(() => {
    setPasskeySupported(!remoteInstance && passkeysSupported());
  }, [remoteInstance]);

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

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      if (authView === "signup") {
        const name = `${firstName} ${lastName}`.trim();
        const result = await signUp.email({ name, email, password });
        const next = signUpNext(result, { email, postLoginUrl, authParams: searchParams });
        if (next.kind === "error") {
          toast("error", next.message ?? t.auth.errors.createFailed);
          setLoading(false);
          return;
        }
        if (next.kind === "verify") {
          router.push(next.href);
          return;
        }
        window.location.href = next.href;
        return;
      }

      const result = await signIn.email({ email, password });
      if (result.error) {
        // Sign-in is blocked until the email is verified (SaaS requires it).
        // Route to the verify page (resend + status) instead of a dead-end toast.
        const err = result.error;
        if (err.code === "EMAIL_NOT_VERIFIED" || err.message?.toLowerCase().includes("verify")) {
          router.push(emailVerificationHref(email, searchParams));
          return; // navigating away — keep the spinner until this page unmounts
        }
        // Stayed on the login page → stop the spinner so they can retry.
        toast("error", err.message ?? t.auth.errors.invalidCredentials);
        setLoading(false);
        return;
      }
      // Success → navigate. Deliberately DO NOT clear loading: full navigation
      // keeps the button busy until the dashboard replaces this page.
      completeSignIn(result.data);
    } catch (err) {
      observeCaughtError(err, "dashboard/app/(auth)/login/page");
      toast("error", isNetworkError(err)
        ? t.auth.errors.serverUnreachable
        : t.auth.errors.generic);
      setLoading(false); // stayed on the page — re-enable the form
    }
  }

  async function handlePasskeySignIn() {
    setLoading(true);
    try {
      const result = await signIn.passkey();
      if (result.error) {
        toast("error", result.error.message ?? t.auth.security.passkeyFailed);
        setLoading(false);
        return;
      }
      completeSignIn(result.data);
    } catch (err) {
      observeCaughtError(err, "dashboard/app/(auth)/login/page");
      toast("error", isNetworkError(err)
        ? t.auth.errors.serverUnreachable
        : t.auth.security.passkeyFailed);
      setLoading(false);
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

  /* ── Local mode: login + signup on the same TruHuddle auth page ── */
  if (!passwordStep && !(authView === "signup" && signupEmailStep)) {
    return (
      <TruHuddleAuthClient
        mode={authView}
        onModeChange={(next) => {
          setAuthView(next);
          setPasswordStep(false);
          setSignupEmailStep(false);
          setPassword("");
          setEmail("");
        }}
        onLoginContinue={(nextEmail) => {
          setEmail(nextEmail);
          setPasswordStep(true);
        }}
        onSignupContinue={({ firstName: first, lastName: last }) => {
          setFirstName(first);
          setLastName(last);
          setSignupEmailStep(true);
        }}
      />
    );
  }

  if (authView === "signup" && signupEmailStep && !passwordStep) {
    return (
      <div className="flex min-h-dvh w-full items-center justify-center bg-surface px-6 py-12 sm:px-12">
        <div className="w-full max-w-sm animate-in fade-in duration-300">
          <div className="mb-12 mt-2">
            <h2 className="mb-2 text-2xl tracking-tight text-foreground">Create Account</h2>
            <div className="text-base text-text-500">
              {firstName} {lastName}
              {" · "}
              <button
                type="button"
                className="text-brand-primary outline-none transition-colors"
                onClick={() => {
                  setSignupEmailStep(false);
                  setEmail("");
                }}
              >
                Change name
              </button>
            </div>
          </div>
          <form
            className="space-y-6"
            autoComplete="off"
            onSubmit={(e) => {
              e.preventDefault();
              if (!email.trim()) return;
              setPasswordStep(true);
            }}
          >
            <div className="space-y-1.5">
              <label className="block text-base text-text-500" htmlFor="signup-email">
                Email ID
              </label>
              <input
                id="signup-email"
                type="email"
                autoComplete="email"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                className="w-full border-b border-line bg-transparent px-2 py-3 text-base text-foreground outline-none transition-all duration-300 focus:border-brand-primary"
              />
            </div>
            <div className="pt-4">
              <ButtonWithLoader
                type="submit"
                loading={false}
                initialText="Continue"
                loadingText="Continue"
                className="md-button w-full"
              />
            </div>
          </form>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-dvh w-full items-center justify-center bg-surface px-6 py-12 sm:px-12">
      <div className="w-full max-w-sm animate-in fade-in duration-300">
        <div className="mb-12 mt-2">
          <h2 className="mb-2 text-2xl tracking-tight text-foreground">
            {authView === "signup" ? "Create Account" : "TruHuddle Workspace"}
          </h2>
          <div className="text-base text-text-500">
            {authView === "signup" ? "Creating " : "Signing in as "}
            <span className="text-foreground">{email}</span>
            {" · "}
            <button
              type="button"
              className="text-brand-primary outline-none transition-colors"
              onClick={() => {
                setPasswordStep(false);
                setPassword("");
                if (authView === "signup") setSignupEmailStep(true);
              }}
            >
              Change email
            </button>
          </div>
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
        <form onSubmit={handleSubmit} className="space-y-6" autoComplete="off">
          <div className="space-y-1.5">
            <label className="block text-base text-text-500" htmlFor="login-password">
              {t.auth.login.passwordLabel}
            </label>
            <input
              id="login-password"
              type="password"
              autoComplete={authView === "signup" ? "new-password" : "current-password"}
              placeholder={t.auth.login.passwordPlaceholder}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={authView === "signup" ? 8 : undefined}
              className="w-full border-b border-line bg-transparent px-2 py-3 text-base text-foreground outline-none transition-all duration-300 focus:border-brand-primary"
            />
            {authView === "login" && (
              <div className="pt-2 text-sm text-text-500">
                <Link
                  href={buildAuthPageHref("/forgot-password", searchParams)}
                  className="text-brand-primary outline-none"
                >
                  {t.auth.login.forgot}
                </Link>
              </div>
            )}
          </div>
          <div className="pt-4">
            <ButtonWithLoader
              type="submit"
              loading={loading}
              initialText={authView === "signup" ? t.auth.register.submit : t.auth.login.submit}
              loadingText={authView === "signup" ? t.auth.register.submitting : t.auth.login.submitting}
              className="md-button w-full"
            />
          </div>
        </form>
        {authView === "login" && passkeySupported && (
          <Button
            type="button"
            variant="secondary"
            disabled={loading}
            className="mt-4 w-full"
            onClick={() => void handlePasskeySignIn()}
          >
            <UiIcon name="key" className="size-4" />
            {t.auth.security.passkeySignIn}
          </Button>
        )}
        {authView === "login" && (
          <OAuthButtons providers={authProviders} callbackURL={postLoginUrl ?? "/"} showDivider />
        )}
        {handleBack && (
          <button type="button" className="mt-6 text-sm text-text-500 outline-none" onClick={handleBack}>
            Back
          </button>
        )}
      </div>
    </div>
  );
}
