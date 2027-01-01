"use client";

import { useEffect, useRef } from "react";
import { useRouter } from "next/navigation";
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

export type TruHuddleSignupValues = {
  name: string;
  email: string;
  password: string;
};

type Props = {
  onSubmit?: (values: TruHuddleSignupValues) => void | Promise<void>;
  error?: string | null;
};

export function TruHuddleSignupClient({ onSubmit, error }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const errorRef = useRef<HTMLDivElement | null>(null);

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
    const name = host.querySelector<HTMLInputElement>('input[name="name"]');
    const email = host.querySelector<HTMLInputElement>('input[name="email"]');
    const password = host.querySelector<HTMLInputElement>('input[name="password"]');
    const submit = host.querySelector<HTMLButtonElement>('button[type="submit"]');
    const spinner = submit?.querySelector<HTMLElement>("span.hidden[aria-hidden='true']");
    const signin = host.querySelector<HTMLButtonElement>("button[type='button']");

    // Error slot sits above the form, matching the login password-step placement.
    let slot = host.querySelector<HTMLDivElement>("[data-signup-error]");
    if (!slot) {
      slot = document.createElement("div");
      slot.dataset.signupError = "true";
      slot.className = "mb-4 hidden rounded-md bg-destructive/10 p-3 text-sm text-destructive";
      form?.parentElement?.insertBefore(slot, form);
    }
    errorRef.current = slot;

    const syncDisabled = () => {
      if (!name || !email || !password || !submit) return;
      const ok =
        name.value.trim().length > 0 &&
        isValidEmail(email.value.trim()) &&
        password.value.length >= 8;
      submit.disabled = !ok;
    };
    syncDisabled();
    name?.addEventListener("input", syncDisabled);
    email?.addEventListener("input", syncDisabled);
    password?.addEventListener("input", syncDisabled);

    const onFormSubmit = async (event: Event) => {
      event.preventDefault();
      if (!name || !email || !password || !submit || submit.disabled) return;
      const values = {
        name: name.value.trim(),
        email: email.value.trim(),
        password: password.value,
      };
      if (!values.name || !isValidEmail(values.email) || values.password.length < 8) return;
      submit.disabled = true;
      spinner?.classList.remove("hidden");
      try {
        if (onSubmit) await onSubmit(values);
        else router.push("/login");
      } finally {
        spinner?.classList.add("hidden");
        syncDisabled();
      }
    };
    form?.addEventListener("submit", onFormSubmit);

    const onSignIn = () => {
      router.push("/login");
    };
    signin?.addEventListener("click", onSignIn);

    return () => {
      name?.removeEventListener("input", syncDisabled);
      email?.removeEventListener("input", syncDisabled);
      password?.removeEventListener("input", syncDisabled);
      form?.removeEventListener("submit", onFormSubmit);
      signin?.removeEventListener("click", onSignIn);
      if (prev.design == null) doc.removeAttribute("data-design-system");
      else doc.setAttribute("data-design-system", prev.design);
      if (prev.darkEnabled == null) doc.removeAttribute("data-platform-dark-enabled");
      else doc.setAttribute("data-platform-dark-enabled", prev.darkEnabled);
      doc.className = prev.className;
    };
  }, [onSubmit, router]);

  useEffect(() => {
    const slot = errorRef.current;
    if (!slot) return;
    if (error) {
      slot.textContent = error;
      slot.classList.remove("hidden");
    } else {
      slot.textContent = "";
      slot.classList.add("hidden");
    }
  }, [error]);

  return (
    <div
      ref={hostRef}
      id="truhuddle-signup-root"
      className="h-full min-h-dvh bg-canvas"
      dangerouslySetInnerHTML={{ __html: TRUHUDDLE_SIGNUP_HTML }}
    />
  );
}
