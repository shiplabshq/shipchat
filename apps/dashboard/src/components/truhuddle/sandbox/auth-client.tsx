"use client";

import { useEffect, useRef, useState } from "react";
import { TRUHUDDLE_AUTH_HTML } from "./auth-markup";
import { TRUHUDDLE_SIGNUP_HTML } from "./signup-markup";

const THEME_KEY = "truhuddle-platform-theme";
const STYLES = [
  "/styles/truhuddle/ui-guidelines.css",
  "/styles/truhuddle/base.css",
  "/styles/truhuddle/shell.css",
  "/styles/truhuddle/workspace.css",
  "/styles/truhuddle/fonts-shell.css",
] as const;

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

export type SignupNames = {
  firstName: string;
  lastName: string;
};

type Props = {
  mode?: AuthMode;
  onModeChange?: (mode: AuthMode) => void;
  onLoginContinue?: (email: string) => void | Promise<void>;
  onSignupContinue?: (names: SignupNames) => void | Promise<void>;
};

/** Login + Create Account toggle on one TruHuddle auth page (exact markup). */
export function TruHuddleAuthClient({
  mode: controlledMode,
  onModeChange,
  onLoginContinue,
  onSignupContinue,
}: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const [internalMode, setInternalMode] = useState<AuthMode>(controlledMode ?? "login");
  const mode = controlledMode ?? internalMode;

  const setMode = (next: AuthMode) => {
    if (controlledMode === undefined) setInternalMode(next);
    onModeChange?.(next);
  };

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
    const host = hostRef.current;
    if (!host) return;

    host.innerHTML = mode === "signup" ? TRUHUDDLE_SIGNUP_HTML : TRUHUDDLE_AUTH_HTML;

    const form = host.querySelector("form");
    const submit = host.querySelector<HTMLButtonElement>('button[type="submit"]');
    const spinner = submit?.querySelector<HTMLElement>("span.hidden[aria-hidden='true']");
    const toggle = host.querySelector<HTMLButtonElement>("button[type='button']");

    const cleanups: Array<() => void> = [];

    if (mode === "login") {
      const email = host.querySelector<HTMLInputElement>('input[type="email"]');
      const syncDisabled = () => {
        if (!email || !submit) return;
        submit.disabled = !isValidEmail(email.value.trim());
      };
      syncDisabled();
      email?.addEventListener("input", syncDisabled);
      cleanups.push(() => email?.removeEventListener("input", syncDisabled));

      const onSubmit = async (event: Event) => {
        event.preventDefault();
        if (!email || !submit || submit.disabled) return;
        const value = email.value.trim();
        if (!isValidEmail(value)) return;
        submit.disabled = true;
        spinner?.classList.remove("hidden");
        try {
          await onLoginContinue?.(value);
        } finally {
          spinner?.classList.add("hidden");
          syncDisabled();
        }
      };
      form?.addEventListener("submit", onSubmit);
      cleanups.push(() => form?.removeEventListener("submit", onSubmit));

      const onToggle = () => setMode("signup");
      toggle?.addEventListener("click", onToggle);
      cleanups.push(() => toggle?.removeEventListener("click", onToggle));
    } else {
      const first = host.querySelector<HTMLInputElement>('input[autocomplete="given-name"]');
      const last = host.querySelector<HTMLInputElement>('input[autocomplete="family-name"]');
      const syncDisabled = () => {
        if (!first || !last || !submit) return;
        submit.disabled = first.value.trim().length < 1 || last.value.trim().length < 1;
      };
      syncDisabled();
      first?.addEventListener("input", syncDisabled);
      last?.addEventListener("input", syncDisabled);
      cleanups.push(() => first?.removeEventListener("input", syncDisabled));
      cleanups.push(() => last?.removeEventListener("input", syncDisabled));

      const onSubmit = async (event: Event) => {
        event.preventDefault();
        if (!first || !last || !submit || submit.disabled) return;
        const names = {
          firstName: first.value.trim(),
          lastName: last.value.trim(),
        };
        if (!names.firstName || !names.lastName) return;
        submit.disabled = true;
        spinner?.classList.remove("hidden");
        try {
          await onSignupContinue?.(names);
        } finally {
          spinner?.classList.add("hidden");
          syncDisabled();
        }
      };
      form?.addEventListener("submit", onSubmit);
      cleanups.push(() => form?.removeEventListener("submit", onSubmit));

      const onToggle = () => setMode("login");
      toggle?.addEventListener("click", onToggle);
      cleanups.push(() => toggle?.removeEventListener("click", onToggle));
    }

    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, [mode, onLoginContinue, onSignupContinue]);

  return (
    <div
      ref={hostRef}
      id="truhuddle-auth-root"
      className="h-full min-h-dvh bg-canvas"
    />
  );
}
