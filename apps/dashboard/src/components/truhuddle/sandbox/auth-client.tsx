"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";

/**
 * Port of TruHuddle auth chunk `3376.64b7168f27fcaca5.js`:
 *   LOGIN  → email → OTP → password (password is local-auth only)
 *   SIGNUP → NAME → ORGANIZATION → EMAIL_ID (+ I agree) → OTP → password
 * CSS: /styles/truhuddle/* (same tokens/classes as TruHuddle).
 */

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

type AuthKind = "LOGIN" | "SIGNUP";
type Phase = "INPUT" | "OTP" | "PASSWORD";
type SignupStep = "NAME" | "ORGANIZATION" | "EMAIL_ID";

type Props = {
  mode?: AuthMode;
  onModeChange?: (mode: AuthMode) => void;
  onLogin?: (email: string, password: string) => void | Promise<void>;
  onSignup?: (values: SignupResult) => void | Promise<void>;
  error?: string | null;
};

/** TruHuddle `Ji` — letters + spaces only, title-cased, max 50. */
function sanitizeName(value: string) {
  return value
    .normalize("NFC")
    .replace(/\s/g, " ")
    .replace(/[^\p{L}\p{M} ]/gu, "")
    .replace(/(?<![\p{L}\p{M}])\p{M}+/gu, "")
    .replace(/ +/g, " ")
    .replace(/^ +/, "")
    .replace(/(^|[ -])(\p{L})/gu, (_, a, b) => a + String(b).toUpperCase())
    .slice(0, 50);
}

/** TruHuddle `i4` — org name sanitizer. */
function sanitizeOrg(value: string) {
  return value
    .normalize("NFC")
    .replace(/\s/g, " ")
    .replace(/[^\p{L}\p{M}\p{N} -]/gu, "")
    .replace(/ +/g, " ")
    .replace(/^ +/, "")
    .replace(/(^|[ -])(\p{L})/gu, (_, a, b) => a + String(b).toUpperCase())
    .slice(0, 50);
}

/** TruHuddle `es` — email sanitizer. */
function sanitizeEmail(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9@._-]/g, "");
}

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

function MdButton({
  disabled,
  loading,
  children,
  type = "submit",
  onClick,
  className = "",
}: {
  disabled?: boolean;
  loading?: boolean;
  children: React.ReactNode;
  type?: "submit" | "button";
  onClick?: () => void;
  className?: string;
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      data-variant="primary"
      className={`md-button w-full  ${className}`.trim()}
    >
      <span className="relative z-10 flex items-center justify-center gap-2">
        <span className={loading ? "inline-flex" : "hidden"} aria-hidden="true">
          <Spinner />
        </span>
        <span className={loading ? "hidden" : "inline-flex items-center justify-center gap-2"}>{children}</span>
      </span>
    </button>
  );
}

export function TruHuddleAuthClient({
  mode: controlledMode,
  onModeChange,
  onLogin,
  onSignup,
  error,
}: Props) {
  const [kind, setKind] = useState<AuthKind>(controlledMode === "signup" ? "SIGNUP" : "LOGIN");
  const [phase, setPhase] = useState<Phase>("INPUT");
  const [step, setStep] = useState<SignupStep>("NAME");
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
    if (controlledMode === undefined) return;
    const next = controlledMode === "signup" ? "SIGNUP" : "LOGIN";
    if (next === kind) return;
    setKind(next);
    setPhase("INPUT");
    setStep("NAME");
    setPassword("");
    setOtp(["", "", "", "", "", ""]);
    setAgreed(false);
    setResendIn(0);
  }, [controlledMode, kind]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const timer = window.setTimeout(() => setResendIn((v) => v - 1), 1000);
    return () => window.clearTimeout(timer);
  }, [resendIn]);

  function switchKind(next: AuthKind) {
    setKind(next);
    setPhase("INPUT");
    setStep("NAME");
    setPassword("");
    setOtp(["", "", "", "", "", ""]);
    setAgreed(false);
    setResendIn(0);
    onModeChange?.(next === "SIGNUP" ? "signup" : "login");
  }

  const continueDisabled = (() => {
    if (loading) return true;
    if (kind === "LOGIN") return email.length < 3;
    if (step === "NAME") return firstName.trim() === "" || lastName.trim() === "";
    if (step === "ORGANIZATION") return accountType === "ORGANIZATION" && organizationName.trim().length < 3;
    if (step === "EMAIL_ID") return email.length < 3 || !agreed;
    return true;
  })();

  function goToOtp() {
    setPhase("OTP");
    setOtp(["", "", "", "", "", ""]);
    setResendIn(60);
  }

  function handleInputSubmit(e: FormEvent) {
    e.preventDefault();
    if (continueDisabled) return;

    // Exact TruHuddle onSubmit:
    // SIGNUP+NAME → ORGANIZATION (or EMAIL_ID if org not required)
    // SIGNUP+ORGANIZATION → EMAIL_ID
    // else → request auth (OTP)
    if (kind === "SIGNUP" && step === "NAME") {
      setStep("ORGANIZATION");
      return;
    }
    if (kind === "SIGNUP" && step === "ORGANIZATION") {
      setStep("EMAIL_ID");
      return;
    }
    if (kind === "SIGNUP" && !agreed) return;
    goToOtp();
  }

  function handleOtpSubmit(e: FormEvent) {
    e.preventDefault();
    const code = otp.join("");
    if (code.length < 6 || loading) return;
    // Local stub: any 6-digit code unlocks the password step.
    setPhase("PASSWORD");
    setPassword("");
  }

  async function handlePasswordSubmit(e: FormEvent) {
    e.preventDefault();
    if (password.length < 8 || loading) return;
    setLoading(true);
    try {
      if (kind === "LOGIN") {
        await onLogin?.(email, password);
      } else {
        await onSignup?.({
          firstName: firstName.trim(),
          lastName: lastName.trim(),
          accountType,
          organizationName: accountType === "ORGANIZATION" ? organizationName.trim() : "",
          email,
          password,
        });
      }
    } finally {
      setLoading(false);
    }
  }

  function setOtpDigit(index: number, raw: string) {
    const digits = raw.replace(/[^0-9]/g, "");
    if (!digits && raw !== "") return;
    const next = [...otp];
    next[index] = digits.slice(-1);
    setOtp(next);
    if (digits && index < 5) otpRefs.current[index + 1]?.focus();
  }

  function onAccountTypeKeyDown(e: KeyboardEvent<HTMLDivElement>) {
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(e.key)) return;
    e.preventDefault();
    const next: AccountType = accountType === "ORGANIZATION" ? "INDIVIDUAL" : "ORGANIZATION";
    setAccountType(next);
  }

  return (
    <div className="flex min-h-dvh w-full items-center bg-surface justify-center ">
      <main className="min-h-dvh w-full bg-surface flex items-center justify-center px-6 py-12 sm:px-12">
        <div className="w-full max-w-sm">
          {phase === "INPUT" && (
            <div className="animate-in fade-in duration-300">
              <div className="mb-12 mt-2">
                <h2 className="text-2xl  text-foreground mb-2 tracking-tight">
                  {kind === "LOGIN" ? `${COMPANY} Workspace` : "Create Account"}
                </h2>
                <div className="text-base text-text-500">
                  {kind === "LOGIN" ? (
                    <>
                      Don&apos;t have an account?{" "}
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => switchKind("SIGNUP")}
                        className="text-brand-primary transition-colors ml-1  outline-none"
                      >
                        Sign up
                      </button>
                    </>
                  ) : (
                    <>
                      Already have an account?{" "}
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => switchKind("LOGIN")}
                        className="text-brand-primary transition-colors ml-1  outline-none"
                      >
                        Log in
                      </button>
                    </>
                  )}
                </div>
              </div>

              <form className="space-y-6" autoComplete="off" onSubmit={handleInputSubmit}>
                {kind === "SIGNUP" && step === "NAME" && (
                  <div className="flex flex-col gap-6">
                    <div className="space-y-1.5">
                      <label className="text-base text-text-500 block ">First Name</label>
                      <input
                        type="text"
                        value={firstName}
                        onChange={(e) => setFirstName(sanitizeName(e.target.value))}
                        required
                        autoComplete="given-name"
                        autoFocus
                        className="w-full px-2 py-3 text-base bg-transparent border-b border-line text-foreground outline-none focus:border-brand-primary transition-all duration-300"
                        placeholder="First name"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <label className="text-base text-text-500 block ">Last Name</label>
                      <input
                        type="text"
                        value={lastName}
                        onChange={(e) => setLastName(sanitizeName(e.target.value))}
                        required
                        autoComplete="family-name"
                        className="w-full px-2 py-3 bg-transparent text-base border-b border-line text-foreground outline-none focus:border-brand-primary transition-all duration-300"
                        placeholder="Last name"
                      />
                    </div>
                  </div>
                )}

                {kind === "SIGNUP" && step === "ORGANIZATION" && (
                  <fieldset className="space-y-3">
                    <legend id="signup-account-type" className="mb-3">
                      How will you use TruHuddle?
                    </legend>
                    <div
                      role="radiogroup"
                      aria-labelledby="signup-account-type"
                      className="grid gap-3"
                      onKeyDown={onAccountTypeKeyDown}
                    >
                      {(["ORGANIZATION", "INDIVIDUAL"] as const).map((option) => {
                        const checked = accountType === option;
                        return (
                          <button
                            key={option}
                            type="button"
                            role="radio"
                            aria-checked={checked}
                            tabIndex={checked ? 0 : -1}
                            onClick={() => setAccountType(option)}
                            className="w-full items-start rounded-2xl bg-subtle p-3 flex gap-3 text-left outline-none"
                          >
                            <span
                              aria-hidden="true"
                              className={`mt-1 inline-flex size-4 shrink-0 items-center justify-center rounded-full border ${
                                checked ? "border-brand-primary bg-brand-primary" : "border-line-strong"
                              }`}
                            >
                              {checked ? <span className="size-1.5 rounded-full bg-surface" /> : null}
                            </span>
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
                          </button>
                        );
                      })}
                    </div>
                    {accountType === "ORGANIZATION" && (
                      <label className="block text-sm">
                        Organization name
                        <input
                          value={organizationName}
                          onChange={(e) => setOrganizationName(sanitizeOrg(e.target.value))}
                          required
                          className="block w-full border-b border-line bg-transparent px-2 py-3 text-base outline-none focus:border-brand-primary"
                          placeholder="Acme Corporation"
                        />
                      </label>
                    )}
                  </fieldset>
                )}

                {(kind === "LOGIN" || (kind === "SIGNUP" && step === "EMAIL_ID")) && (
                  <div className="space-y-6 animate-in fade-in zoom-in-95 duration-200">
                    <div className="space-y-1.5">
                      <label className="text-base text-text-500 block ">Email ID</label>
                      <input
                        type="email"
                        value={email}
                        onChange={(e) => setEmail(sanitizeEmail(e.target.value))}
                        required
                        autoFocus
                        className="w-full px-2 py-3 bg-transparent text-base border-b border-line text-foreground outline-none focus:border-brand-primary transition-all duration-300"
                        placeholder="name@company.com"
                      />
                    </div>
                    {kind === "SIGNUP" && (
                      <div className="flex items-start gap-3 mt-4">
                        <input
                          type="checkbox"
                          id="zairus-terms"
                          checked={agreed}
                          onChange={(e) => setAgreed(e.target.checked)}
                          className="mt-0.5 w-4 h-4 bg-surface border-line-strong rounded text-brand-primary focus:ring-brand-primary accent-brand-primary cursor-pointer"
                          required
                        />
                        <label htmlFor="zairus-terms" className="text-base text-text-500 cursor-pointer leading-snug select-none">
                          I agree to {COMPANY}&apos;s{" "}
                          <a href={TERMS_URL} target="_blank" rel="noreferrer" className="text-brand-primary hover:underline outline-none">
                            Terms of Service
                          </a>{" "}
                          and{" "}
                          <a href={PRIVACY_URL} target="_blank" rel="noreferrer" className="text-brand-primary hover:underline outline-none">
                            Privacy Policy
                          </a>
                          .
                        </label>
                      </div>
                    )}
                  </div>
                )}

                {error ? (
                  <div className="rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
                    {error}
                  </div>
                ) : null}

                <div className="pt-4">
                  <MdButton disabled={continueDisabled} loading={loading}>
                    Continue
                  </MdButton>
                </div>
              </form>
            </div>
          )}

          {phase === "OTP" && (
            <div className="animate-in fade-in duration-300">
              <div className="mb-10 mt-2">
                <h2 className="text-2xl  text-foreground mb-2 tracking-tight">Security Check</h2>
                <p className="text-base text-text-500">Enter the code sent to {email}</p>
              </div>
              <form className="space-y-8" autoComplete="off" onSubmit={handleOtpSubmit}>
                <div
                  className="flex justify-between gap-2"
                  onPaste={(e) => {
                    e.preventDefault();
                    const pasted = e.clipboardData.getData("text/plain").replace(/[^0-9]/g, "");
                    if (!pasted) return;
                    const next = [...otp];
                    const n = Math.min(pasted.length, 6);
                    for (let i = 0; i < n; i++) next[i] = pasted[i]!;
                    setOtp(next);
                    if (n < 6) otpRefs.current[n]?.focus();
                    else {
                      otpRefs.current[5]?.focus();
                      setPhase("PASSWORD");
                      setPassword("");
                    }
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
                      className="w-10 h-10 text-center text-base bg-transparent border-b-2 border-line text-foreground outline-none focus:border-brand-primary transition-all duration-300"
                    />
                  ))}
                </div>
                <div className="flex flex-col gap-4">
                  <MdButton disabled={otp.join("").length < 6} loading={loading}>
                    Verify Code
                  </MdButton>
                  <div className="text-center pt-2">
                    <button
                      type="button"
                      onClick={() => {
                        setOtp(["", "", "", "", "", ""]);
                        setResendIn(60);
                        otpRefs.current[0]?.focus();
                      }}
                      disabled={resendIn > 0 || loading}
                      className="inline-flex w-full min-h-11 items-center justify-center rounded-full border border-line bg-surface px-5 py-2.5 text-base text-text-600 hover:bg-subtle hover:text-foreground transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-primary/30 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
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
                <h2 className="text-2xl  text-foreground mb-2 tracking-tight">
                  {kind === "SIGNUP" ? "Create Account" : `${COMPANY} Workspace`}
                </h2>
                <div className="text-base text-text-500">
                  {kind === "SIGNUP" ? "Creating " : "Signing in as "}
                  <span className="text-foreground">{email}</span>
                  {" · "}
                  <button
                    type="button"
                    className="text-brand-primary transition-colors outline-none"
                    onClick={() => {
                      setPhase("INPUT");
                      setPassword("");
                      if (kind === "SIGNUP") setStep("EMAIL_ID");
                    }}
                  >
                    Change email
                  </button>
                </div>
              </div>
              {error ? (
                <div className="mb-4 rounded-md bg-destructive/10 p-3 text-sm text-destructive" role="alert">
                  {error}
                </div>
              ) : null}
              <form className="space-y-6" autoComplete="off" onSubmit={(e) => void handlePasswordSubmit(e)}>
                <div className="space-y-1.5">
                  <label className="text-base text-text-500 block ">Password</label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete={kind === "SIGNUP" ? "new-password" : "current-password"}
                    placeholder="At least 8 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full px-2 py-3 bg-transparent text-base border-b border-line text-foreground outline-none focus:border-brand-primary transition-all duration-300"
                  />
                </div>
                <div className="pt-4">
                  <MdButton disabled={password.length < 8} loading={loading}>
                    {kind === "SIGNUP" ? "Create account" : "Sign in"}
                  </MdButton>
                </div>
              </form>
            </div>
          )}
        </div>
      </main>
    </div>
  );
}
