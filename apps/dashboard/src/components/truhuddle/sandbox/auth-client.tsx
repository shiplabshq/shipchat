"use client";

import { useEffect, useRef, useState } from "react";

const THEME_KEY = "truhuddle-platform-theme";
const STYLES = [
  "/styles/truhuddle/ui-guidelines.css",
  "/styles/truhuddle/base.css",
  "/styles/truhuddle/shell.css",
  "/styles/truhuddle/workspace.css",
  "/styles/truhuddle/fonts-shell.css",
] as const;

const COMPANY = "TruHuddle";
const TERMS_URL = "https://truhuddle.com/terms-of-service";
const PRIVACY_URL = "https://truhuddle.com/privacy-policy";
const INPUT_CLASS =
  "w-full px-2 py-3 bg-transparent text-base border-b border-line text-foreground outline-none focus:border-brand-primary transition-all duration-300";
const LABEL_CLASS = "text-base text-text-500 block ";

function readTheme(): "light" | "dark" {
  try {
    const cookie = document.cookie
      .split("; ")
      .find((item) => item.startsWith(`${THEME_KEY}=`))
      ?.split("=")[1];
    const saved = cookie || localStorage.getItem(THEME_KEY);
    return saved === "dark" ? "dark" : "light";
  } catch {
    return "light";
  }
}

function applyTheme(theme: "light" | "dark") {
  const root = document.documentElement;
  root.dataset.platformTheme = theme;
  root.dataset.colorMode = theme;
  root.style.colorScheme = theme;
  try {
    localStorage.setItem(THEME_KEY, theme);
    document.cookie = `${THEME_KEY}=${theme}; path=/; max-age=31536000; SameSite=Lax`;
  } catch {
    /* ignore */
  }
}

function ensureStyles() {
  for (const href of STYLES) {
    if (document.querySelector(`link[data-truhuddle-style="${href}"]`)) continue;
    const link = document.createElement("link");
    link.rel = "stylesheet";
    link.href = href;
    link.dataset.truhuddleStyle = href;
    document.head.appendChild(link);
  }
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
}

export type AuthMode = "login" | "signup";
export type AccountType = "ORGANIZATION" | "INDIVIDUAL";

export type SignupResult = {
  firstName: string;
  lastName: string;
  accountType: AccountType;
  organizationName: string;
  email: string;
  password: string;
};

type SignupStep = "NAME" | "ORGANIZATION" | "EMAIL_ID" | "OTP" | "PASSWORD";
type Phase = "INPUT" | "OTP" | "PASSWORD";

type Props = {
  mode?: AuthMode;
  onModeChange?: (mode: AuthMode) => void;
  onLogin?: (email: string, password: string) => void | Promise<void>;
  onSignup?: (values: SignupResult) => void | Promise<void>;
  error?: string | null;
};

function Spinner() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" color="currentColor" className="animate-spin" data-icon-style="stroke-rounded" aria-hidden="true">
      <path d="M12 3V6" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
      <path d="M12 18V21" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
      <path d="M21 12L18 12" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
      <path d="M6 12L3 12" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
      <path d="M18.3635 5.63672L16.2422 7.75804" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
      <path d="M7.75804 16.2422L5.63672 18.3635" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
      <path d="M18.3635 18.3635L16.2422 16.2422" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
      <path d="M7.75804 7.75804L5.63672 5.63672" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
    </svg>
  );
}

function ContinueButton({ disabled, loading, label = "Continue" }: { disabled?: boolean; loading?: boolean; label?: string }) {
  return (
    <button type="submit" disabled={disabled || loading} data-variant="primary" aria-busy={loading || undefined} className="md-button w-full">
      <span className="relative z-10 flex items-center justify-center gap-2">
        <span className={loading ? "inline-flex" : "hidden"} aria-hidden="true">
          <Spinner />
        </span>
        <span className={loading ? "hidden" : "inline-flex items-center justify-center gap-2"}>{label}</span>
      </span>
    </button>
  );
}

/**
 * Exact TruHuddle auth flow on one page:
 * login: email → password
 * signup: name → workspace/agent → email + agree → security code → password
 */
export function TruHuddleAuthClient({
  mode: controlledMode,
  onModeChange,
  onLogin,
  onSignup,
  error,
}: Props) {
  const [internalMode, setInternalMode] = useState<AuthMode>(controlledMode ?? "login");
  const mode = controlledMode ?? internalMode;
  const setMode = (next: AuthMode) => {
    if (controlledMode === undefined) setInternalMode(next);
    onModeChange?.(next);
  };

  const [phase, setPhase] = useState<Phase>("INPUT");
  const [signupStep, setSignupStep] = useState<SignupStep>("NAME");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [accountType, setAccountType] = useState<AccountType>("ORGANIZATION");
  const [organizationName, setOrganizationName] = useState("");
  const [email, setEmail] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [otp, setOtp] = useState(["", "", "", "", "", ""]);
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const otpRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    ensureStyles();
    const doc = document.documentElement;
    const prev = {
      design: doc.getAttribute("data-design-system"),
      darkEnabled: doc.getAttribute("data-platform-dark-enabled"),
      className: doc.className,
    };
    doc.dataset.designSystem = "truhuddle";
    doc.dataset.platformDarkEnabled = "true";
    doc.classList.add("h-full", "bg-canvas", "font-sans");
    applyTheme(readTheme());
    return () => {
      if (prev.design == null) doc.removeAttribute("data-design-system");
      else doc.setAttribute("data-design-system", prev.design);
      if (prev.darkEnabled == null) doc.removeAttribute("data-platform-dark-enabled");
      else doc.setAttribute("data-platform-dark-enabled", prev.darkEnabled);
      doc.className = prev.className;
    };
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((value) => value - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  function resetToInput(nextMode: AuthMode) {
    setMode(nextMode);
    setPhase("INPUT");
    setSignupStep("NAME");
    setPassword("");
    setOtp(["", "", "", "", "", ""]);
    setAgreed(false);
  }

  const continueDisabled = (() => {
    if (loading) return true;
    if (mode === "login") return email.trim().length < 3 || !isValidEmail(email.trim());
    if (signupStep === "NAME") return firstName.trim() === "" || lastName.trim() === "";
    if (signupStep === "ORGANIZATION") {
      return accountType === "ORGANIZATION" && organizationName.trim().length < 3;
    }
    if (signupStep === "EMAIL_ID") return email.trim().length < 3 || !isValidEmail(email.trim()) || !agreed;
    return true;
  })();

  async function handleInputContinue(e: React.FormEvent) {
    e.preventDefault();
    if (continueDisabled) return;

    if (mode === "login") {
      setPhase("PASSWORD");
      return;
    }

    if (signupStep === "NAME") {
      setSignupStep("ORGANIZATION");
      return;
    }
    if (signupStep === "ORGANIZATION") {
      setSignupStep("EMAIL_ID");
      return;
    }
    if (signupStep === "EMAIL_ID") {
      setPhase("OTP");
      setSignupStep("OTP");
      setResendIn(60);
      setOtp(["", "", "", "", "", ""]);
    }
  }

  async function handleOtpVerify(e: React.FormEvent) {
    e.preventDefault();
    const code = otp.join("");
    if (code.length < 6) return;
    // Local stub: any 6-digit code advances to password.
    setPhase("PASSWORD");
    setSignupStep("PASSWORD");
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (password.length < 8) return;
    setLoading(true);
    try {
      if (mode === "login") {
        await onLogin?.(email.trim(), password);
      } else {
        await onSignup?.({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          accountType,
          organizationName: accountType === "ORGANIZATION" ? organizationName.trim() : "",
          email: email.trim(),
          password,
        });
      }
    } finally {
      setLoading(false);
    }
  }

  function setOtpDigit(index: number, raw: string) {
    const digit = raw.replace(/[^0-9]/g, "").slice(-1);
    const next = [...otp];
    next[index] = digit;
    setOtp(next);
    if (digit && index < 5) otpRefs.current[index + 1]?.focus();
  }

  return (
    <div id="truhuddle-auth-root" className="flex min-h-dvh w-full items-center justify-center bg-surface">
      <main className="flex min-h-dvh w-full items-center justify-center bg-surface px-6 py-12 sm:px-12">
        <div className="w-full max-w-sm">
          {phase === "INPUT" && (
            <div className="animate-in fade-in duration-300">
              <div className="mb-12 mt-2">
                <h2 className="mb-2 text-2xl tracking-tight text-foreground">
                  {mode === "login" ? "TruHuddle Workspace" : "Create Account"}
                </h2>
                <div className="text-base text-text-500">
                  {mode === "login" ? (
                    <>
                      Don&apos;t have an account?{" "}
                      <button
                        type="button"
                        className="ml-1 text-brand-primary outline-none transition-colors"
                        onClick={() => resetToInput("signup")}
                      >
                        Sign up
                      </button>
                    </>
                  ) : (
                    <>
                      Already have an account?{" "}
                      <button
                        type="button"
                        className="ml-1 text-brand-primary outline-none transition-colors"
                        onClick={() => resetToInput("login")}
                      >
                        Log in
                      </button>
                    </>
                  )}
                </div>
              </div>

              <form className="space-y-6" autoComplete="off" onSubmit={(e) => void handleInputContinue(e)}>
                {mode === "signup" && signupStep === "NAME" && (
                  <div className="flex flex-col gap-6">
                    <div className="space-y-1.5">
                      <label className={LABEL_CLASS}>First Name</label>
                      <input
                        type="text"
                        required
                        autoComplete="given-name"
                        autoFocus
                        placeholder="First name"
                        value={firstName}
                        onChange={(e) => setFirstName(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className={LABEL_CLASS}>Last Name</label>
                      <input
                        type="text"
                        required
                        autoComplete="family-name"
                        placeholder="Last name"
                        value={lastName}
                        onChange={(e) => setLastName(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                  </div>
                )}

                {mode === "signup" && signupStep === "ORGANIZATION" && (
                  <fieldset className="space-y-3">
                    <legend id="signup-account-type" className="mb-3">
                      How will you use TruHuddle?
                    </legend>
                    <div role="radiogroup" aria-labelledby="signup-account-type" className="grid gap-3">
                      {(["ORGANIZATION", "INDIVIDUAL"] as const).map((option) => (
                        <label
                          key={option}
                          className="flex w-full cursor-pointer items-start gap-3 rounded-2xl bg-subtle p-3"
                        >
                          <input
                            type="radio"
                            name="account-type"
                            className="mt-1 accent-brand-primary"
                            checked={accountType === option}
                            onChange={() => setAccountType(option)}
                          />
                          <span>
                            <span className="block">
                              {option === "ORGANIZATION" ? "Create a workspace" : "Create an agent account"}
                            </span>
                            <span className="block text-sm text-text-500">
                              {option === "ORGANIZATION"
                                ? "Set up customer support for your organization."
                                : "Join an existing workspace by invitation. Until an organization invites you, only Profile settings are available."}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                    {accountType === "ORGANIZATION" && (
                      <label className="block text-sm">
                        Organization name
                        <input
                          value={organizationName}
                          onChange={(e) => setOrganizationName(e.target.value)}
                          required
                          placeholder="Acme Corporation"
                          className="block w-full border-b border-line bg-transparent px-2 py-3 text-base outline-none focus:border-brand-primary"
                        />
                      </label>
                    )}
                  </fieldset>
                )}

                {(mode === "login" || (mode === "signup" && signupStep === "EMAIL_ID")) && (
                  <div className="space-y-6 animate-in fade-in zoom-in-95 duration-200">
                    <div className="space-y-1.5">
                      <label className={LABEL_CLASS}>Email ID</label>
                      <input
                        type="email"
                        required
                        autoFocus
                        autoComplete="email"
                        placeholder="name@company.com"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        className={INPUT_CLASS}
                      />
                    </div>
                    {mode === "signup" && (
                      <div className="mt-4 flex items-start gap-3">
                        <input
                          type="checkbox"
                          id="zairus-terms"
                          checked={agreed}
                          onChange={(e) => setAgreed(e.target.checked)}
                          required
                          className="accent-brand-primary mt-0.5 h-4 w-4 cursor-pointer rounded border-line-strong bg-surface text-brand-primary focus:ring-brand-primary"
                        />
                        <label htmlFor="zairus-terms" className="cursor-pointer select-none text-base leading-snug text-text-500">
                          I agree to {COMPANY}&apos;s{" "}
                          <a href={TERMS_URL} target="_blank" rel="noreferrer" className="text-brand-primary outline-none hover:underline">
                            Terms of Service
                          </a>{" "}
                          and{" "}
                          <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className="text-brand-primary outline-none hover:underline">
                            Privacy Policy
                          </a>
                          .
                        </label>
                      </div>
                    )}
                  </div>
                )}

                {error && (
                  <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
                )}

                <div className="pt-4">
                  <ContinueButton disabled={continueDisabled} loading={loading} />
                </div>
              </form>
            </div>
          )}

          {phase === "OTP" && (
            <div className="animate-in fade-in duration-300">
              <div className="mb-10 mt-2">
                <h2 className="mb-2 text-2xl tracking-tight text-foreground">Security Check</h2>
                <p className="text-base text-text-500">Enter the code sent to {email}</p>
              </div>
              <form className="space-y-8" autoComplete="off" onSubmit={(e) => void handleOtpVerify(e)}>
                <div
                  className="flex justify-between gap-2"
                  onPaste={(e) => {
                    e.preventDefault();
                    const pasted = e.clipboardData.getData("text/plain").replace(/[^0-9]/g, "");
                    if (!pasted) return;
                    const next = [...otp];
                    for (let i = 0; i < Math.min(pasted.length, 6); i++) next[i] = pasted[i]!;
                    setOtp(next);
                    otpRefs.current[Math.min(pasted.length, 5)]?.focus();
                  }}
                >
                  {otp.map((digit, index) => (
                    <input
                      key={index}
                      ref={(el) => {
                        otpRefs.current[index] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => setOtpDigit(index, e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Backspace" && !otp[index] && index > 0) {
                          otpRefs.current[index - 1]?.focus();
                        }
                      }}
                      className="h-10 w-10 border-b-2 border-line bg-transparent text-center text-base text-foreground outline-none transition-all duration-300 focus:border-brand-primary"
                    />
                  ))}
                </div>
                <div className="flex flex-col gap-4">
                  <ContinueButton disabled={otp.join("").length < 6} loading={loading} label="Verify Code" />
                  <div className="pt-2 text-center">
                    <button
                      type="button"
                      disabled={resendIn > 0 || loading}
                      onClick={() => {
                        setOtp(["", "", "", "", "", ""]);
                        setResendIn(60);
                        otpRefs.current[0]?.focus();
                      }}
                      className="inline-flex min-h-11 w-full items-center justify-center rounded-full border border-line bg-surface px-5 py-2.5 text-base text-text-600 outline-none transition-colors hover:bg-subtle hover:text-foreground focus-visible:ring-2 focus-visible:ring-brand-primary/30 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {resendIn > 0 ? `Resend code in ${resendIn}s` : "Resend verification code"}
                    </button>
                  </div>
                </div>
              </form>
            </div>
          )}

          {phase === "PASSWORD" && (
            <div className="animate-in fade-in duration-300">
              <div className="mb-12 mt-2">
                <h2 className="mb-2 text-2xl tracking-tight text-foreground">
                  {mode === "signup" ? "Create Account" : "TruHuddle Workspace"}
                </h2>
                <div className="text-base text-text-500">
                  {mode === "signup" ? "Creating " : "Signing in as "}
                  <span className="text-foreground">{email}</span>
                  {" · "}
                  <button
                    type="button"
                    className="text-brand-primary outline-none transition-colors"
                    onClick={() => {
                      setPhase("INPUT");
                      setPassword("");
                      if (mode === "signup") setSignupStep("EMAIL_ID");
                    }}
                  >
                    Change email
                  </button>
                </div>
              </div>
              {error && (
                <div className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive">{error}</div>
              )}
              <form className="space-y-6" autoComplete="off" onSubmit={(e) => void handlePasswordSubmit(e)}>
                <div className="space-y-1.5">
                  <label className={LABEL_CLASS}>Password</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className={INPUT_CLASS}
                  />
                </div>
                <div className="pt-4">
                  <ContinueButton
                    disabled={password.length < 8}
                    loading={loading}
                    label={mode === "signup" ? "Create account" : "Sign in"}
                  />
                </div>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
