"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
import { TRUHUDDLE_AUTH_HTML } from "./auth-markup";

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

type Props = {
  onContinue?: (email: string) => void | Promise<void>;
};

export function TruHuddleAuthClient({ onContinue }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const router = useRouter();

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

    const host = hostRef.current;
    if (!host) return;

    const form = host.querySelector("form");
    const email = host.querySelector<HTMLInputElement>('input[type="email"]');
    const submit = host.querySelector<HTMLButtonElement>('button[type="submit"]');
    const spinner = submit?.querySelector<HTMLElement>("span.hidden[aria-hidden='true']");
    const signup = host.querySelector<HTMLButtonElement>("button[type='button']");

    const syncDisabled = () => {
      if (!email || !submit) return;
      submit.disabled = !isValidEmail(email.value.trim());
    };
    syncDisabled();
    email?.addEventListener("input", syncDisabled);

    const onSubmit = async (event: Event) => {
      event.preventDefault();
      if (!email || !submit || submit.disabled) return;
      const value = email.value.trim();
      if (!isValidEmail(value)) return;
      submit.disabled = true;
      spinner?.classList.remove("hidden");
      try {
        if (onContinue) await onContinue(value);
        else router.push(`/?email=${encodeURIComponent(value)}`);
      } finally {
        spinner?.classList.add("hidden");
        syncDisabled();
      }
    };
    form?.addEventListener("submit", onSubmit);

    const onSignup = () => {
      router.push("/register");
    };
    signup?.addEventListener("click", onSignup);

    return () => {
      email?.removeEventListener("input", syncDisabled);
      form?.removeEventListener("submit", onSubmit);
      signup?.removeEventListener("click", onSignup);
      if (prev.design == null) doc.removeAttribute("data-design-system");
      else doc.setAttribute("data-design-system", prev.design);
      if (prev.darkEnabled == null) doc.removeAttribute("data-platform-dark-enabled");
      else doc.setAttribute("data-platform-dark-enabled", prev.darkEnabled);
      doc.className = prev.className;
    };
  }, [onContinue, router]);

  return (
    <div
      ref={hostRef}
      id="truhuddle-auth-root"
      className="h-full min-h-dvh bg-canvas"
      dangerouslySetInnerHTML={{ __html: TRUHUDDLE_AUTH_HTML }}
    />
  );
}
