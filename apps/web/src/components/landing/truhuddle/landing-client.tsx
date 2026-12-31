"use client";

import { useEffect } from "react";
import { TRUHUDDLE_LANDING_HTML } from "./markup";

const THEME_KEY = "truhuddle-platform-theme";
const STYLES = [
  "/styles/truhuddle/ui-guidelines.css",
  "/styles/truhuddle/base.css",
  "/styles/truhuddle/landing-hero.css",
  "/styles/truhuddle/landing-page.css",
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
  root.querySelectorAll<HTMLButtonElement>('[aria-label="Use light theme"], [aria-label="Use dark theme"]').forEach((btn) => {
    const isLight = btn.getAttribute("aria-label") === "Use light theme";
    const active = (theme === "light" && isLight) || (theme === "dark" && !isLight);
    btn.setAttribute("aria-pressed", active ? "true" : "false");
    btn.classList.toggle("bg-canvas", active && theme === "light");
    btn.classList.toggle("dark:bg-primary-container", active);
    btn.classList.toggle("text-text-700", active && theme === "light");
    btn.classList.toggle("dark:text-on-primary-container", active);
    btn.classList.toggle("text-text-400", !active);
  });
}

function wireFooterAccordions(root: HTMLElement) {
  root.querySelectorAll<HTMLButtonElement>(".editorial-footer button.w-full.flex.items-center.justify-between").forEach((btn) => {
    if (btn.dataset.wired === "1") return;
    btn.dataset.wired = "1";
    btn.addEventListener("click", () => {
      const panel = btn.nextElementSibling as HTMLElement | null;
      if (!panel) return;
      const open = panel.classList.contains("grid-rows-[1fr]");
      panel.classList.toggle("grid-rows-[1fr]", !open);
      panel.classList.toggle("opacity-100", !open);
      panel.classList.toggle("grid-rows-[0fr]", open);
      panel.classList.toggle("opacity-0", open);
      const chevron = btn.querySelector("svg");
      chevron?.classList.toggle("rotate-180", !open);
    });
  });
}

function wireThemeButtons(root: HTMLElement) {
  root.querySelectorAll<HTMLButtonElement>('[aria-label="Use light theme"], [aria-label="Use dark theme"]').forEach((btn) => {
    if (btn.dataset.wired === "1") return;
    btn.dataset.wired = "1";
    btn.addEventListener("click", () => {
      const next = btn.getAttribute("aria-label") === "Use dark theme" ? "dark" : "light";
      applyTheme(next);
    });
  });
}

function wireReveals(root: HTMLElement) {
  const nodes = root.querySelectorAll<HTMLElement>("[data-lp-reveal]");
  if (!nodes.length) return;
  if (!("IntersectionObserver" in window)) {
    nodes.forEach((el) => {
      el.dataset.lpVisible = "true";
    });
    return;
  }
  const io = new IntersectionObserver(
    (entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting) continue;
        (entry.target as HTMLElement).dataset.lpVisible = "true";
        io.unobserve(entry.target);
      }
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.12 },
  );
  nodes.forEach((el) => io.observe(el));
  return () => io.disconnect();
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

export function TruHuddleLandingClient() {
  useEffect(() => {
    ensureStyles();
    const html = document.documentElement;
    const prev = {
      design: html.getAttribute("data-design-system"),
      darkEnabled: html.getAttribute("data-platform-dark-enabled"),
      className: html.className,
    };

    html.dataset.designSystem = "truhuddle";
    html.dataset.platformDarkEnabled = "true";
    html.classList.add("h-full", "bg-canvas", "font-sans");
    applyTheme(readTheme());

    const host = document.getElementById("truhuddle-landing-root");
    if (!host) return;

    const cleanupReveal = wireReveals(host);
    wireThemeButtons(host);
    wireFooterAccordions(host);

    const wordmark = host.querySelector<SVGElement>(".el-footer-wordmark");
    if (wordmark) {
      const io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (entry.isIntersecting) {
              wordmark.dataset.revealed = "true";
              io.disconnect();
            }
          }
        },
        { threshold: 0.2 },
      );
      io.observe(wordmark);
    }

    return () => {
      cleanupReveal?.();
      if (prev.design == null) html.removeAttribute("data-design-system");
      else html.setAttribute("data-design-system", prev.design);
      if (prev.darkEnabled == null) html.removeAttribute("data-platform-dark-enabled");
      else html.setAttribute("data-platform-dark-enabled", prev.darkEnabled);
      html.className = prev.className;
    };
  }, []);

  return (
    <div
      id="truhuddle-landing-root"
      className="h-full"
      // Exact TruHuddle landing markup (icons, structure, classes).
      dangerouslySetInnerHTML={{ __html: TRUHUDDLE_LANDING_HTML }}
    />
  );
}
