"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "@/lib/auth-client";
import { useInbox } from "@/components/support/inbox-context";
import {
  DEFAULT_WIDGET_PREVIEW,
  TruHuddleSandboxOverlays,
  type SandboxContact,
  type SandboxOverlay,
  type WidgetPreviewAppearance,
} from "./sandbox-overlays";

const THEME_KEY = "truhuddle-platform-theme";
/** Same key TruHuddle SupportShell uses for rail expand/collapse. */
const RAIL_EXPANDED_KEY = "truhuddle:compact-navigation";
const STYLES = [
  "/styles/truhuddle/ui-guidelines.css",
  "/styles/truhuddle/base.css",
  "/styles/truhuddle/shell.css",
  "/styles/truhuddle/workspace.css",
  "/styles/truhuddle/fonts-shell.css",
] as const;

/** Exact outer shell from the TruHuddle dump around md-application. */
function wrapDumpViewport(innerHtml: string) {
  return `<div class="h-full relative flex flex-col overflow-hidden"><div class="fixed inset-0 z-0" aria-hidden="true"></div><main data-page-scroll="true" class="relative z-20 grow h-full overflow-y-auto overflow-x-hidden" data-app-viewport="fixed"><main class="h-full min-h-0">${innerHtml}</main></main></div>`;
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
  document
    .querySelectorAll<HTMLButtonElement>(
      '[aria-label="Switch to dark mode"], [aria-label="Switch to light mode"]',
    )
    .forEach((btn) => {
      btn.setAttribute(
        "aria-label",
        theme === "dark" ? "Switch to light mode" : "Switch to dark mode",
      );
      btn.setAttribute(
        "title",
        theme === "dark" ? "Switch to light mode" : "Switch to dark mode",
      );
      const label = btn.querySelector("span:last-child");
      if (label) label.textContent = theme === "dark" ? "Light appearance" : "Dark appearance";
    });
}

function ensureStyles() {
  for (const href of STYLES) {
    let link = document.querySelector<HTMLLinkElement>(`link[data-truhuddle-style="${href}"]`);
    if (!link) {
      link = document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      link.dataset.truhuddleStyle = href;
      document.head.appendChild(link);
    } else {
      // Keep dump CSS after OpenShip bundles so md-rail rules win.
      document.head.appendChild(link);
    }
  }
  // Drop the old home-grown rail !important sheet if a prior session injected it.
  document.getElementById("truhuddle-rail-fix")?.remove();
}

function wireTheme(root: HTMLElement) {
  root
    .querySelectorAll<HTMLButtonElement>(
      '[aria-label="Switch to dark mode"], [aria-label="Switch to light mode"]',
    )
    .forEach((btn) => {
      if (btn.dataset.wired === "1") return;
      btn.dataset.wired = "1";
      btn.addEventListener("click", () => {
        applyTheme(readTheme() === "dark" ? "light" : "dark");
      });
    });
}

function readRailExpanded(): boolean {
  try {
    return localStorage.getItem(RAIL_EXPANDED_KEY) !== "false";
  } catch {
    return true;
  }
}

function writeRailExpanded(expanded: boolean) {
  try {
    localStorage.setItem(RAIL_EXPANDED_KEY, String(expanded));
  } catch {
    /* ignore */
  }
}

/** Mirror TruHuddle SupportShell rail: data-rail-expanded + md-rail-labeled + label spans. */
function applyRailExpanded(root: HTMLElement, expanded: boolean) {
  const shell = root.querySelector<HTMLElement>(".md-app-shell");
  if (!shell) return;

  shell.setAttribute("data-rail-expanded", expanded ? "true" : "false");

  root.querySelectorAll<HTMLElement>("aside.md-rail .md-rail-nav").forEach((nav) => {
    nav.classList.toggle("md-rail-labeled", expanded);
    nav.querySelectorAll<HTMLAnchorElement>("a.md-nav-item").forEach((item) => {
      const label = item.querySelector<HTMLElement>(":scope > span.truncate");
      if (label) {
        label.hidden = !expanded;
        label.style.display = expanded ? "" : "none";
      }
      if (expanded) {
        item.removeAttribute("title");
      } else {
        const title =
          item.getAttribute("aria-label")?.split(",")[0]?.trim() ||
          label?.textContent?.trim() ||
          "";
        if (title) item.title = title;
      }
    });
  });

  root
    .querySelectorAll<HTMLButtonElement>(
      '[aria-label="Collapse navigation"], [aria-label="Expand navigation"]',
    )
    .forEach((btn) => {
      btn.setAttribute("aria-expanded", expanded ? "true" : "false");
      btn.setAttribute("aria-label", expanded ? "Collapse navigation" : "Expand navigation");
      btn.setAttribute("title", expanded ? "Collapse navigation" : "Expand navigation");
      const label = btn.querySelector("span:last-child");
      if (label) label.textContent = expanded ? "Collapse sidebar" : "Expand sidebar";
    });
}

function wireRailCollapse(root: HTMLElement) {
  const shell = root.querySelector<HTMLElement>(".md-app-shell");
  const btn = root.querySelector<HTMLButtonElement>(
    '[aria-label="Collapse navigation"], [aria-label="Expand navigation"]',
  );
  if (!shell || !btn) return;

  applyRailExpanded(root, readRailExpanded());

  if (btn.dataset.wired === "1") return;
  btn.dataset.wired = "1";
  btn.addEventListener("click", () => {
    const next = shell.getAttribute("data-rail-expanded") === "false";
    writeRailExpanded(next);
    applyRailExpanded(root, next);
  });
}

function wireLogout(root: HTMLElement) {
  root.querySelectorAll<HTMLButtonElement>('[aria-label="Log out"]').forEach((btn) => {
    if (btn.dataset.wired === "1") return;
    btn.dataset.wired = "1";
    btn.addEventListener("click", () => {
      void (async () => {
        try {
          await signOut();
        } catch {
          /* still leave the sandbox */
        }
        window.location.href = "/auth";
      })();
    });
  });
}

function wireMute(root: HTMLElement, muted: boolean, toggleMuted: () => void) {
  root
    .querySelectorAll<HTMLButtonElement>('[aria-label="Message and call sounds"]')
    .forEach((btn) => {
      btn.setAttribute("aria-pressed", muted ? "false" : "true");
      btn.setAttribute(
        "title",
        muted ? "Unmute message and call sounds" : "Mute message and call sounds",
      );
      const label = btn.querySelector("span:last-child");
      if (label) label.textContent = muted ? "Unmute sounds" : "Mute sounds";
      if (btn.dataset.wired === "1") return;
      btn.dataset.wired = "1";
      btn.addEventListener("click", () => toggleMuted());
    });
}

function isAccountButton(btn: HTMLButtonElement) {
  const text = btn.textContent?.replace(/\s+/g, " ").trim() || "";
  if (text.includes("Your account")) return true;
  const label = btn.getAttribute("aria-label") || "";
  return Boolean(
    label && btn.querySelector("img.rounded-lg, img.size-6") && text.toLowerCase().includes("account"),
  );
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

const ICON = {
  back: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" color="currentColor"><path d="M15 6C15 6 9.00001 10.4189 9 12C8.99999 13.5812 15 18 15 18" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`,
  call: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" color="currentColor"><path d="M3.5 5.5C3.5 14.06 9.94 20.5 18.5 20.5H19.5C20.3284 20.5 21 19.8284 21 19V16.5C21 15.9477 20.5523 15.5 20 15.5H16.5C15.9477 15.5 15.5 15.9477 15.5 16.5V17.5C15.5 17.7761 15.2761 18 15 18C10.0294 18 6 13.9706 6 9C6 8.72386 6.22386 8.5 6.5 8.5H7.5C8.05228 8.5 8.5 8.05228 8.5 7.5V4C8.5 3.44772 8.05228 3 7.5 3H5C4.17157 3 3.5 3.67157 3.5 4.5V5.5Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`,
  spark: `<svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" color="currentColor"><path d="M12 3V6M12 18V21M5.6 5.6L7.7 7.7M16.3 16.3L18.4 18.4M3 12H6M18 12H21M5.6 18.4L7.7 16.3M16.3 7.7L18.4 5.6" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><circle cx="12" cy="12" r="3.5" stroke="currentColor" stroke-width="1.5"></circle></svg>`,
  more: `<svg xmlns="http://www.w3.org/2000/svg" width="23" height="23" viewBox="0 0 24 24" fill="none" color="currentColor"><path d="M12 13C12.5523 13 13 12.5523 13 12C13 11.4477 12.5523 11 12 11C11.4477 11 11 11.4477 11 12C11 12.5523 11.4477 13 12 13Z" stroke="currentColor" stroke-width="1.5"></path><path d="M12 6C12.5523 6 13 5.55228 13 5C13 4.44772 12.5523 4 12 4C11.4477 4 11 4.44772 11 5C11 5.55228 11.4477 6 12 6Z" stroke="currentColor" stroke-width="1.5"></path><path d="M12 20C12.5523 20 13 19.5523 13 19C13 18.4477 12.5523 18 12 18C11.4477 18 11 18.4477 11 19C11 19.5523 11.4477 20 12 20Z" stroke="currentColor" stroke-width="1.5"></path></svg>`,
  assign: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" color="currentColor"><path d="M12 12C14.7614 12 17 9.76142 17 7C17 4.23858 14.7614 2 12 2C9.23858 2 7 4.23858 7 7C7 9.76142 9.23858 12 12 12Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><path d="M16 21V19.5C16 17.567 14.433 16 12.5 16H11.5C9.567 16 8 17.567 8 19.5V21" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><path d="M19 8V14M22 11H16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`,
  photo: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" color="currentColor"><path d="M12.6974 3.5H11.303C10.5884 3.5 10.2311 3.5 9.91067 3.612C9.71499 3.68039 9.53113 3.77879 9.36568 3.90367C9.09474 4.10816 8.89655 4.40544 8.50018 5C8.29717 5.30453 7.99794 5.75337 7.87867 5.87871C7.58314 6.18927 7.19563 6.39666 6.77329 6.47029C6.60284 6.5 6.41985 6.5 6.05387 6.5C5.07379 6.5 4.58376 6.5 4.18307 6.61342C3.18074 6.89716 2.39734 7.68055 2.1136 8.68289C2.00018 9.08357 2.00018 9.57361 2.00018 10.5537V14.5C2.00018 17.3284 2.00018 18.7426 2.87886 19.6213C3.75754 20.5 5.17176 20.5 8.00018 20.5H16.0002C18.8286 20.5 20.2428 20.5 21.1215 19.6213C22.0002 18.7426 22.0002 17.3284 22.0002 14.5V10.5537C22.0002 9.57361 22.0002 9.08357 21.8868 8.68289C21.603 7.68055 20.8196 6.89716 19.8173 6.61342C19.4166 6.5 18.9266 6.5 17.9465 6.5C17.5805 6.5 17.3975 6.5 17.2271 6.47029C16.8047 6.39666 16.4172 6.18927 16.1217 5.87871C16.0024 5.75336 15.7032 5.30451 15.5002 5C15.1038 4.40544 14.9056 4.10816 14.6347 3.90367C14.4692 3.77879 14.2854 3.68039 14.0897 3.612C13.7693 3.5 13.412 3.5 12.6974 3.5Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><path d="M16 13C16 15.2091 14.2091 17 12 17C9.79086 17 8 15.2091 8 13C8 10.7909 9.79086 9 12 9C14.2091 9 16 10.7909 16 13Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`,
  note: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" color="currentColor"><path d="M16 2V6M8 2V6" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><path d="M13 22H8C5.17157 22 3.75736 22 2.87868 21.1213C2 20.2426 2 18.8284 2 16V10C2 7.17157 2 5.75736 2.87868 4.87868C3.75736 4 5.17157 4 8 4H16C18.8284 4 20.2426 4 21.1213 4.87868C22 5.75736 22 7.17157 22 10V13" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><path d="M16.5 22L22 16.5M22 16.5V20.5M22 16.5H18" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`,
  quick: `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" color="currentColor"><path d="M13 3L4.5 13.5H11L10 21L19.5 9.5H13L13 3Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`,
  send: `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" color="currentColor"><path d="M12 19V5M12 5L6 11M12 5L18 11" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`,
  lock: `<svg xmlns="http://www.w3.org/2000/svg" width="40" height="40" viewBox="0 0 24 24" fill="none" color="currentColor"><path d="M7 10V8C7 5.23858 9.23858 3 12 3C14.7614 3 17 5.23858 17 8V10" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><path d="M5 10H19C20.1046 10 21 10.8954 21 12V19C21 20.1046 20.1046 21 19 21H5C3.89543 21 3 20.1046 3 19V12C3 10.8954 3.89543 10 5 10Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`,
  close: `<svg xmlns="http://www.w3.org/2000/svg" width="19" height="19" viewBox="0 0 24 24" fill="none" color="currentColor"><path d="M18 6L6 18M6 6L18 18" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`,
} as const;

function inboxMessageBubble(opts: {
  name: string;
  body: string;
  time?: string;
  avatar?: string;
  outgoing?: boolean;
}) {
  const { name, body, time, avatar, outgoing = false } = opts;
  const initial = escapeHtml((name.trim()[0] || "?").toUpperCase());
  const avatarHtml = avatar
    ? `<img class="size-7 rounded-full object-cover workspace-avatar bg-subtle" alt="" src="${escapeHtml(avatar)}">`
    : initial;
  const bubbleTone = outgoing
    ? "bg-[var(--ui-message-outgoing)] text-[color:var(--ui-on-message-outgoing)]"
    : "bg-subtle text-foreground";
  return `<div class="support-message-row flex items-start gap-2 ${outgoing ? "flex-row-reverse" : ""}">
  <span class="mt-0.5 grid size-7 shrink-0 place-items-center rounded-full bg-surface-container text-sm text-foreground overflow-hidden">${avatarHtml}</span>
  <div class="min-w-0 max-w-[85%] ${outgoing ? "text-right" : ""}">
    <div class="mb-1 flex flex-wrap items-baseline gap-x-2 px-1 ${outgoing ? "justify-end" : ""}">
      <span class="text-xs text-foreground">${escapeHtml(name)}</span>
      ${time ? `<time class="text-xs text-text-500">${escapeHtml(time)}</time>` : ""}
    </div>
    <div data-message-reaction-wrap="true" class="relative w-fit max-w-full pb-0 ${outgoing ? "ms-auto" : ""}">
      <div data-message-bubble="true" class="w-fit max-w-full rounded-2xl px-3 py-2 text-start ${outgoing ? "ms-auto " : ""}${bubbleTone}">${escapeHtml(body)}</div>
      <div data-message-reactions="true" class="absolute bottom-0 flex gap-0.5 ${outgoing ? "end-1" : "start-1"}"></div>
    </div>
  </div>
</div>`;
}

function inboxContactPaneHtml(name: string, avatar: string, preview: string) {
  return `<aside class="workspace-contact-pane" aria-label="Customer details">
  <header>
    <h2>Customer details</h2>
    <button type="button" class="md-icon-button md-state" aria-label="Close customer details">${ICON.close}</button>
  </header>
  <div class="workspace-contact-body space-y-4">
    <div class="flex items-center gap-3">
      <img class="size-12 rounded-full object-cover workspace-avatar bg-subtle shrink-0" alt="" src="${escapeHtml(avatar)}">
      <div class="min-w-0">
        <p class="truncate text-base text-foreground">${escapeHtml(name)}</p>
        <p class="truncate text-sm text-text-500">Customer</p>
      </div>
    </div>
    <section class="border-t border-line-soft pt-4">
      <h3 class="mb-2 text-sm">This conversation</h3>
      <dl>
        <div>
          <dt>Latest message</dt>
          <dd>${escapeHtml(preview)}</dd>
        </div>
      </dl>
    </section>
  </div>
</aside>`;
}

function inboxOpenThreadHtml(opts: {
  name: string;
  preview: string;
  avatar: string;
  badgeHtml: string;
  timeLabel: string;
  assigned: boolean;
}) {
  const { name, preview, avatar, badgeHtml, timeLabel, assigned } = opts;
  const status = "Online";
  const assignChip = assigned
    ? ""
    : `<div class="mb-2 flex justify-end">
  <button type="button" data-inbox-assign class="inline-flex items-center gap-2 rounded-full bg-tertiary-container px-4 py-2 text-sm text-on-tertiary-container disabled:opacity-40">
    ${ICON.assign}<span>Assign to me</span>
  </button>
</div>`;
  const composerDisabled = assigned ? "" : "disabled";
  return `<div class="md-thread-frame">
  <div class="md-thread-header">
    <button type="button" class="md-icon-button md-state" aria-label="Back to conversations">${ICON.back}</button>
    <div class="min-w-0 flex-1">
      <span class="flex min-w-0 items-center gap-3">
        <button type="button" aria-label="Show customer details" aria-expanded="false" class="shrink-0 rounded-xl focus-visible:outline-2 focus-visible:outline-brand-primary">
          <span class="relative inline-flex shrink-0">
            <img class="size-10 rounded-full object-cover workspace-avatar bg-subtle" alt="" src="${escapeHtml(avatar)}">
            ${badgeHtml}
          </span>
        </button>
        <span class="min-w-0 flex-1">
          <span class="block truncate text-base">${escapeHtml(name)}</span>
          <span class="flex min-w-0 items-center gap-2 text-xs text-text-500">
            <span aria-hidden="true" class="size-1.5 shrink-0 rounded-full bg-success"></span>
            <span title="${status}" class="min-w-0 max-w-[60%] truncate">${status}</span>
          </span>
        </span>
      </span>
    </div>
    <button type="button" aria-label="Voice call" title="Voice call" class="md-icon-button md-state md-thread-header-tool shrink-0">${ICON.call}</button>
    <button type="button" aria-label="Smart Reply" aria-haspopup="dialog" class="md-icon-button md-state md-thread-header-tool">${ICON.spark}</button>
    <button type="button" aria-label="Conversation actions" aria-haspopup="dialog" class="md-icon-button md-state self-start">${ICON.more}</button>
  </div>
  <div class="md-thread-body">
    <div class="relative min-h-0 flex-1 flex flex-col">
      <div data-inbox-messages class="flex-1 min-h-0 overflow-y-auto overscroll-contain space-y-3 py-3">
        <div class="flex justify-center py-2"><span class="text-xs text-text-400">Today</span></div>
        ${inboxMessageBubble({ name, body: preview, time: timeLabel, avatar })}
      </div>
    </div>
  </div>
  <div class="md-thread-composer pt-2 shrink-0">
    ${assignChip}
    <form data-inbox-composer>
      <div class="assistant-input support-composer" data-waiting="false">
        <div class="support-composer-surface bg-surface">
          <textarea rows="1" aria-label="Message" ${composerDisabled} maxlength="6000" placeholder="Reply to this customer…" class="prompt-textarea min-w-0 bg-transparent outline-none"></textarea>
          <div class="flex items-end justify-between gap-2 pt-1">
            <div class="flex min-w-0 flex-wrap items-center gap-1">
              <button type="button" ${composerDisabled} aria-label="Attach photo" title="Attach photo" class="size-7 rounded-full flex items-center justify-center text-text-500 hover:bg-subtle disabled:opacity-30">${ICON.photo}</button>
              <button type="button" ${composerDisabled} aria-label="Internal note" aria-pressed="false" title="Internal note" class="flex h-7 w-7 items-center justify-center gap-1.5 rounded-full text-text-500 hover:bg-subtle disabled:opacity-30">${ICON.note}</button>
              <button type="button" ${composerDisabled} aria-label="Quick messages" title="Quick messages" class="size-7 grid place-items-center rounded-full text-text-500 hover:bg-subtle disabled:opacity-30">${ICON.quick}</button>
            </div>
            <button type="submit" aria-label="Send message" ${composerDisabled} class="size-7 rounded-full bg-brand-primary text-on-primary shrink-0 flex items-center justify-center disabled:opacity-40">${ICON.send}</button>
          </div>
        </div>
      </div>
    </form>
  </div>
</div>`;
}

function inboxWaitingHtml() {
  return `<div class="flex h-full min-h-0 flex-col">
  <button type="button" class="self-start md-icon-button" aria-label="Back to conversations">${ICON.back}</button>
  <div class="flex flex-1 flex-col items-center justify-center gap-3 text-center text-text-500">
    ${ICON.lock}
    <p>Waiting for permission</p>
    <p class="max-w-xs text-sm">Accept this conversation to view its messages and customer details.</p>
  </div>
  <div class="flex gap-2 pt-3">
    <button type="button" data-variant="primary" class="md-button min-w-0 flex-1 px-3!" data-inbox-accept><span class="relative z-10">Accept</span></button>
    <button type="button" data-variant="light" class="md-button min-w-0 flex-1 px-3!" data-inbox-decline><span class="relative z-10">Decline</span></button>
    <button type="button" data-variant="light" class="md-button min-w-0 flex-1 px-3!" data-inbox-busy><span class="relative z-10">Busy</span></button>
  </div>
</div>`;
}

function wireInboxConversations(root: HTMLElement) {
  const grid = root.querySelector<HTMLElement>(".md-inbox-grid");
  const thread = root.querySelector<HTMLElement>(".md-inbox-thread");
  const rows = root.querySelectorAll<HTMLButtonElement>(".md-inbox-rows button[type='button']");
  if (!grid || !thread || rows.length === 0) return;

  const emptyHtml = thread.innerHTML;

  const closeDetails = () => {
    grid.setAttribute("data-details-open", "false");
    grid.querySelector(".workspace-contact-pane")?.remove();
  };

  const closeThread = () => {
    grid.setAttribute("data-thread-open", "false");
    closeDetails();
    rows.forEach((row) => row.setAttribute("data-active", "false"));
    thread.innerHTML = emptyHtml;
  };

  const bindThreadChrome = (opts: {
    name: string;
    preview: string;
    avatar: string;
  }) => {
    const back = thread.querySelectorAll<HTMLButtonElement>('[aria-label="Back to conversations"]');
    back.forEach((btn) => btn.addEventListener("click", closeThread));

    const detailsBtn = thread.querySelector<HTMLButtonElement>('[aria-label="Show customer details"]');
    detailsBtn?.addEventListener("click", () => {
      const open = grid.getAttribute("data-details-open") === "true";
      if (open) {
        closeDetails();
        detailsBtn.setAttribute("aria-expanded", "false");
        return;
      }
      closeDetails();
      grid.insertAdjacentHTML("beforeend", inboxContactPaneHtml(opts.name, opts.avatar, opts.preview));
      grid.setAttribute("data-details-open", "true");
      detailsBtn.setAttribute("aria-expanded", "true");
      grid
        .querySelector<HTMLButtonElement>('[aria-label="Close customer details"]')
        ?.addEventListener("click", () => {
          closeDetails();
          detailsBtn.setAttribute("aria-expanded", "false");
        });
    });

    const assignBtn = thread.querySelector<HTMLButtonElement>("[data-inbox-assign]");
    assignBtn?.addEventListener("click", () => {
      assignBtn.closest("div")?.remove();
      thread.querySelectorAll<HTMLTextAreaElement | HTMLButtonElement>("textarea, button[type='submit'], [aria-label='Attach photo'], [aria-label='Internal note'], [aria-label='Quick messages']").forEach((el) => {
        el.removeAttribute("disabled");
      });
    });

    const form = thread.querySelector<HTMLFormElement>("[data-inbox-composer]");
    const messages = thread.querySelector<HTMLElement>("[data-inbox-messages]");
    form?.addEventListener("submit", (event) => {
      event.preventDefault();
      const textarea = form.querySelector<HTMLTextAreaElement>("textarea");
      const value = textarea?.value.trim() || "";
      if (!value || !messages || !textarea || textarea.disabled) return;
      const now = new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
      messages.insertAdjacentHTML(
        "beforeend",
        inboxMessageBubble({
          name: "You",
          body: value,
          time: now,
          outgoing: true,
        }),
      );
      textarea.value = "";
      messages.scrollTop = messages.scrollHeight;
    });
  };

  const openThread = (btn: HTMLButtonElement, assigned: boolean) => {
    rows.forEach((row) => row.setAttribute("data-active", "false"));
    btn.setAttribute("data-active", "true");
    grid.setAttribute("data-thread-open", "true");
    closeDetails();

    const name =
      btn.querySelector(".text-foreground")?.textContent?.trim() || "Conversation";
    const preview =
      btn.querySelector(".text-text-500")?.textContent?.trim() || "No messages yet.";
    const avatar =
      btn.querySelector<HTMLImageElement>("img.workspace-avatar, img.rounded-full")?.src ||
      `/api/avatar?name=${encodeURIComponent(name)}`;
    const timeLabel =
      btn.querySelector("time")?.textContent?.trim() ||
      new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
    const flag = btn.querySelector<HTMLElement>(
      ".absolute.bottom-0.right-0.grid, .absolute.bottom-0.right-0.inline-flex",
    );
    const badgeHtml = flag
      ? `<span class="absolute bottom-0 right-0 grid size-3.5 place-items-center overflow-hidden rounded-full bg-surface-container text-text-500 ring-2 ring-surface">${flag.innerHTML}</span>`
      : "";

    thread.innerHTML = inboxOpenThreadHtml({
      name,
      preview,
      avatar,
      badgeHtml,
      timeLabel,
      assigned,
    });
    bindThreadChrome({ name, preview, avatar });
  };

  rows.forEach((btn) => {
    if (btn.dataset.wired === "inbox-row") return;
    btn.dataset.wired = "inbox-row";
    btn.addEventListener("click", () => {
      const waiting =
        !!btn.querySelector(".bg-warning-soft") ||
        /waiting for your acceptance/i.test(btn.textContent || "");

      rows.forEach((row) => row.setAttribute("data-active", "false"));
      btn.setAttribute("data-active", "true");
      grid.setAttribute("data-thread-open", "true");
      closeDetails();

      if (waiting) {
        thread.innerHTML = inboxWaitingHtml();
        thread.querySelectorAll<HTMLButtonElement>('[aria-label="Back to conversations"]').forEach((el) =>
          el.addEventListener("click", closeThread),
        );
        thread.querySelector<HTMLButtonElement>("[data-inbox-accept]")?.addEventListener("click", () => {
          openThread(btn, true);
        });
        thread.querySelector<HTMLButtonElement>("[data-inbox-decline]")?.addEventListener("click", closeThread);
        thread.querySelector<HTMLButtonElement>("[data-inbox-busy]")?.addEventListener("click", closeThread);
        return;
      }

      openThread(btn, true);
    });
  });
}

const DELETE_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" color="currentColor" data-icon-style="stroke-rounded"><path d="M18.8516 16.3743L19.5 6H4.5L5.14839 16.3743C5.315 19.0401 5.39831 20.373 6.26426 21.1865C7.13021 22 8.46571 22 11.1367 22H12.8633C15.5343 22 16.8698 22 17.7357 21.1865C18.6017 20.373 18.685 19.0401 18.8516 16.3743Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><path d="M16 6H21M16 6L15.3778 4.34082C15.0007 3.33524 14.8122 2.83245 14.4402 2.50292C14.3213 2.39765 14.1904 2.3069 14.0501 2.2326C13.6109 2 13.074 2 12 2C10.926 2 10.3891 2 9.9499 2.2326C9.8096 2.3069 9.67865 2.39765 9.55982 2.50292C9.18783 2.83245 8.99928 3.33524 8.62219 4.34082L8 6M16 6H8M3 6H8" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`;

function readContactsFromDom(root: HTMLElement): SandboxContact[] {
  const rows = root.querySelectorAll<HTMLElement>(".md-contacts-panel .md-lined-list > [data-active]");
  const contacts: SandboxContact[] = [];
  rows.forEach((row) => {
    const name =
      row.querySelector(".text-base")?.textContent?.trim() ||
      row.querySelector("span.block")?.textContent?.trim() ||
      "";
    const email =
      row.querySelector<HTMLElement>(".text-text-500")?.getAttribute("title") ||
      row.querySelector(".text-text-500")?.textContent?.trim() ||
      "";
    const avatar =
      row.querySelector<HTMLImageElement>("img.workspace-avatar, img.rounded-full")?.getAttribute("src") ||
      `/api/avatar?name=${encodeURIComponent(name)}`;
    if (!name && !email) return;
    contacts.push({ name, email, avatar });
  });
  return contacts;
}

function updateContactsPagination(root: HTMLElement) {
  const label = root.querySelector<HTMLElement>(".md-contacts-panel .md-pagination > span");
  if (!label) return;
  const count = root.querySelectorAll(".md-contacts-panel .md-lined-list > [data-active]").length;
  label.textContent = count === 0 ? "No contacts" : "Page 1 of 1";
}

function contactRowHtml(contact: { name: string; email: string; avatar: string }) {
  return `<div data-active="false" class="flex items-center justify-between gap-2 py-2 px-2.5 rounded-xl hover:bg-subtle"><button type="button" class="flex items-center gap-2.5 min-w-0 flex-1 text-left"><span class="relative size-8 shrink-0 inline-flex"><img class="size-full object-cover rounded-full workspace-avatar bg-subtle" alt="" loading="lazy" src="${escapeHtml(contact.avatar)}"></span><span class="min-w-0 flex-1"><span class="block text-base truncate">${escapeHtml(contact.name)}</span><span title="${escapeHtml(contact.email)}" class="block w-[28ch] max-w-full text-sm text-text-500 truncate">${escapeHtml(contact.email)}</span></span></button><button type="button" aria-label="Delete contact" class="p-2 text-text-400">${DELETE_ICON}</button></div>`;
}

function wireContacts(
  root: HTMLElement,
  openOverlay: (kind: Exclude<SandboxOverlay, null>) => void,
  setContacts: (contacts: SandboxContact[]) => void,
  setDeleteTarget: (contact: SandboxContact | null) => void,
) {
  const panel = root.querySelector<HTMLElement>(".md-contacts-panel");
  if (!panel) return;

  const sync = () => setContacts(readContactsFromDom(root));
  sync();

  const searchBtn = panel.querySelector<HTMLButtonElement>('[aria-label="Search contacts"]');
  if (searchBtn && searchBtn.dataset.wired !== "1") {
    searchBtn.dataset.wired = "1";
    searchBtn.addEventListener("click", (event) => {
      event.preventDefault();
      sync();
      openOverlay("contact-search");
    });
  }

  panel.querySelectorAll<HTMLButtonElement>("button.md-button").forEach((btn) => {
    const text = btn.textContent?.replace(/\s+/g, " ").trim() || "";
    if (!text.includes("Add contact")) return;
    if (btn.dataset.wired === "1") return;
    btn.dataset.wired = "1";
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      openOverlay("contact-add");
    });
  });

  const wireRows = () => {
    panel.querySelectorAll<HTMLElement>(".md-lined-list > [data-active]").forEach((row) => {
      const buttons = Array.from(row.querySelectorAll<HTMLButtonElement>("button[type='button']"));
      const deleteBtn = buttons.find((btn) => btn.getAttribute("aria-label") === "Delete contact");
      const selectBtn = buttons.find((btn) => btn !== deleteBtn);

      if (selectBtn && selectBtn.dataset.wired !== "contact-row") {
        selectBtn.dataset.wired = "contact-row";
        selectBtn.addEventListener("click", () => {
          panel.querySelectorAll<HTMLElement>(".md-lined-list > [data-active]").forEach((item) => {
            item.setAttribute("data-active", "false");
            item.classList.remove("bg-subtle");
          });
          row.setAttribute("data-active", "true");
          row.classList.add("bg-subtle");
        });
      }

      if (deleteBtn && deleteBtn.dataset.wired !== "contact-delete") {
        deleteBtn.dataset.wired = "contact-delete";
        deleteBtn.addEventListener("click", (event) => {
          event.preventDefault();
          event.stopPropagation();
          const name =
            row.querySelector(".text-base")?.textContent?.trim() ||
            row.querySelector("span.block")?.textContent?.trim() ||
            "";
          const email =
            row.querySelector<HTMLElement>(".text-text-500")?.getAttribute("title") ||
            row.querySelector(".text-text-500")?.textContent?.trim() ||
            "";
          const avatar =
            row.querySelector<HTMLImageElement>("img")?.getAttribute("src") ||
            `/api/avatar?name=${encodeURIComponent(name)}`;
          row.dataset.deletePending = "1";
          setDeleteTarget({ name, email, avatar });
          openOverlay("contact-delete");
        });
      }
    });
  };

  wireRows();
  (root as HTMLElement & { __wireContactRows?: () => void }).__wireContactRows = wireRows;
  (root as HTMLElement & { __syncContacts?: () => void }).__syncContacts = sync;
}

const SETTINGS_NAME_RE = /^[A-Za-z]{3,}$/;

const SETTINGS_MEMBERS_HTML = `<div class="md-pinned-card md-scroll-panel flex flex-col gap-6 rounded-2xl p-6 bg-surface w-full" data-settings-panel="members"><div class="flex items-start justify-between gap-4 flex-wrap"><div><h2 class="text-foreground text-xl mb-1 tracking-tight">Team members</h2><p class="text-base text-text-500">People with access to Northstar Studio.</p></div><button type="button" data-variant="primary" class="md-button px-3! text-sm"><span class="relative z-10 inline-flex items-center justify-center gap-2">Invite member</span></button></div><div class="md-lined-list"><div class="flex items-center justify-between gap-3 py-2.5 px-1"><div class="flex items-center gap-3 min-w-0"><img class="size-9 rounded-full object-cover shrink-0" alt="" src="/assets/sandbox/amara.webp"><div class="min-w-0"><p class="text-base text-foreground truncate">Amara Johnson</p><p class="text-sm text-text-500 truncate">empiretech@duck.com</p></div></div><span class="text-sm text-text-500 capitalize shrink-0">owner</span></div><div class="flex items-center justify-between gap-3 py-2.5 px-1"><div class="flex items-center gap-3 min-w-0"><img class="size-9 rounded-full object-cover shrink-0" alt="" src="/assets/sandbox/noah.webp"><div class="min-w-0"><p class="text-base text-foreground truncate">Noah Okonkwo</p><p class="text-sm text-text-500 truncate">noah@northstar.studio</p></div></div><span class="text-sm text-text-500 capitalize shrink-0">admin</span></div><div class="flex items-center justify-between gap-3 py-2.5 px-1"><div class="flex items-center gap-3 min-w-0"><img class="size-9 rounded-full object-cover shrink-0" alt="" src="/assets/sandbox/hana.webp"><div class="min-w-0"><p class="text-base text-foreground truncate">Hana Reyes</p><p class="text-sm text-text-500 truncate">hana@northstar.studio</p></div></div><span class="text-sm text-text-500 capitalize shrink-0">member</span></div></div></div>`;

const SETTINGS_ORG_HTML = `<div class="md-pinned-card md-scroll-panel flex flex-col gap-8 rounded-2xl p-6 bg-surface w-full" data-settings-panel="organization"><div><h2 class="text-foreground text-xl mb-1 tracking-tight">Organization</h2><p class="text-base text-text-500">Workspace name and public details for Northstar Studio.</p></div><form class="flex flex-1 flex-col gap-6 w-full max-w-5xl" autocomplete="off" data-settings-org-form="1"><div class="space-y-2 w-full max-w-xl"><label class="text-base text-text-500 block">Workspace name</label><input placeholder="Workspace name" autocomplete="off" spellcheck="false" class="w-full px-2 py-3 text-base bg-transparent border-b border-line text-foreground transition-all outline-none focus:border-brand-primary" type="text" value="Northstar Studio"></div><div class="space-y-2 w-full max-w-xl"><label class="text-base text-text-500 block">Support email</label><input placeholder="support@company.com" autocomplete="off" spellcheck="false" class="w-full px-2 py-3 text-base bg-transparent border-b border-line text-foreground transition-all outline-none focus:border-brand-primary" type="email" value="hello@northstar.studio"></div><div class="pt-4"><button type="submit" data-variant="primary" class="md-button px-3! text-sm"><span class="relative z-10 inline-flex items-center justify-center gap-2">Save organization</span></button></div></form></div>`;

function wireWorkspaceSettingsNav(settingsRoot: HTMLElement) {
  const path = `${window.location.pathname}${window.location.search}`;
  const pathname = window.location.pathname;
  const tab = new URLSearchParams(window.location.search).get("tab");
  settingsRoot.querySelectorAll<HTMLAnchorElement>("a.workspace-setting-link").forEach((link) => {
    const href = link.getAttribute("href") || "";
    let current = false;
    if (href.includes("?")) {
      current = path === href;
    } else if (href === "/settings") {
      // Profile link — only current when settings has no tab query.
      current = pathname === "/settings" && !tab;
    } else {
      current = pathname === href || path === href;
    }
    if (current) link.setAttribute("aria-current", "page");
    else link.removeAttribute("aria-current");
  });
}

const WIDGET_CHEVRON = `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" color="currentColor" class="text-text-400 shrink-0" data-icon-style="stroke-rounded"><path d="M9.00005 6C9.00005 6 15 10.4189 15 12C15 13.5812 9 18 9 18" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`;

const WIDGET_FOOTER_HTML = `<div class="flex w-full flex-col gap-2 pt-2" data-widget-footer="1"><button type="button" data-variant="outline" class="md-button w-full" data-widget-action="analyze"><span class="relative z-10 inline-flex items-center justify-center gap-2">Analyze widget</span></button><button type="button" data-variant="primary" class="md-button w-full" data-widget-action="save"><span class="relative z-10 inline-flex items-center justify-center gap-2">Save Changes</span></button></div>`;

function widgetSwitchRow(title: string, subtitle: string, checked: boolean) {
  return `<div class="flex items-center justify-between gap-4 py-2"><div class="flex flex-col min-w-0"><div class="flex flex-wrap items-center gap-x-2 gap-y-1"><span class="text-base text-foreground tracking-tight">${title}</span></div><span class="text-base text-text-500">${subtitle}</span></div><button type="button" role="switch" aria-label="${title}" aria-checked="${checked ? "true" : "false"}" class="md-switch" data-widget-switch="1"><span class="md-switch-thumb"></span></button></div>`;
}

function widgetSettingsRow(title: string, subtitle: string, action: string) {
  return `<button type="button" class="md-settings-row md-state" data-widget-action="${action}"><span class="min-w-0 flex-1"><span class="block truncate text-base text-foreground">${title}</span><span class="block truncate text-sm text-text-500 mt-0.5">${subtitle}</span></span>${WIDGET_CHEVRON}</button>`;
}

const WIDGET_FEATURES_HTML = `<div class="md-pinned-card md-scroll-panel flex flex-col gap-8 animate-in rounded-2xl p-4 sm:p-6 bg-surface fade-in duration-300" data-widget-panel="features"><div class="flex flex-col gap-2">${[
  widgetSwitchRow("Enable customer chat", "Show your support widget on connected websites and apps. Turning it off hides the widget.", true),
  widgetSwitchRow("Show floating launcher", "Turn off to open the widget from your own button.", true),
  widgetSwitchRow("Launcher notification badge", "Show the unread message count. Customers can also turn it off in their widget profile.", true),
  widgetSwitchRow("Abuse protection", "Temporarily pause unusually high, sustained AI or call request activity for up to 60 minutes.", true),
  widgetSwitchRow("Automatic assigning", "Assign new human conversations to an available teammate automatically.", false),
  widgetSwitchRow("Always Online", "Show your team as available in the widget. Call routing stays the same.", false),
  widgetSwitchRow("Show AI badge", "Label messages written by an AI agent.", true),
  widgetSwitchRow("Open directly to a new message", "Start with the message composer when a customer first opens the widget.", false),
  widgetSwitchRow("Image Attachments", "Let customers and teammates share images. Uses workspace storage.", true),
  widgetSwitchRow("Voice Notes", "Allow microphone recordings in conversations.", true),
  widgetSwitchRow("Preview images in chat", "Show images inline. Turn this off to load images only when someone opens them.", true),
  widgetSwitchRow("Allow customer calls", "Let customers start calls during working hours.", true),
  widgetSwitchRow("Widget on the Right", "On places the widget on the right. Off places it on the left.", true),
  widgetSwitchRow("AI Agent by Default", "Start with your AI agent, then hand over to a teammate when needed.", false),
  widgetSwitchRow("Powered by TruHuddle", "Show the TruHuddle credit at the bottom of the widget.", true),
].join("")}</div>${WIDGET_FOOTER_HTML}</div>`;

const WIDGET_CONFIGURATIONS_HTML = `<div class="md-pinned-card md-scroll-panel flex flex-col gap-8 animate-in rounded-2xl p-4 sm:p-6 bg-surface fade-in duration-300" data-widget-panel="configurations"><div class="space-y-6"><p class="text-base text-foreground">Widget Integration</p><div class="space-y-2 flex-1 w-full"><label class="text-base text-text-500 block" for="widget-app-id">App ID</label><input id="widget-app-id" autocomplete="off" spellcheck="false" class="w-full px-2 py-3 text-base bg-transparent border-b border-line text-foreground transition-all outline-none focus:border-brand-primary disabled:opacity-50" type="text" value="ns_live_northstar_demo" disabled=""></div><p class="text-base text-text-500">Install your widget from Developer. Server credentials stay on your backend.</p></div><div class="flex flex-col gap-2">${widgetSettingsRow("Integration &amp; Security", "Allowed websites, app identifiers and verified access.", "security")}${widgetSettingsRow("Availability", "Time zone, working days and opening hours.", "availability")}${widgetSettingsRow("Workspace activity", "Review workspace changes and team activity.", "activity")}${widgetSettingsRow("Chat preferences", "Control incoming previews and message sounds on this browser.", "chat-preferences")}</div>${WIDGET_FOOTER_HTML}</div>`;

function readLabeledInput(root: HTMLElement, labelText: string) {
  const labels = root.querySelectorAll("label");
  for (const label of labels) {
    if ((label.textContent || "").trim() !== labelText) continue;
    const id = label.getAttribute("for");
    const input = (id ? root.querySelector<HTMLInputElement>(`#${CSS.escape(id)}`) : null)
      || label.parentElement?.querySelector<HTMLInputElement>("input");
    if (input) return input.value;
  }
  return "";
}

function readWidgetPreviewAppearance(
  root: HTMLElement,
  placementRight: boolean,
  branding: boolean,
): WidgetPreviewAppearance {
  const greeting = readLabeledInput(root, "Widget greeting").trim() || DEFAULT_WIDGET_PREVIEW.greeting;
  const headline = readLabeledInput(root, "Widget headline").trim() || DEFAULT_WIDGET_PREVIEW.headline;
  const supportName = readLabeledInput(root, "Support Name").trim() || DEFAULT_WIDGET_PREVIEW.supportName;
  const starters = Array.from(root.querySelectorAll<HTMLElement>(".rounded-full.bg-subtle > span.truncate"))
    .map((el) => (el.textContent || "").trim())
    .filter(Boolean)
    .slice(0, 5);
  return {
    greeting,
    headline,
    starters: starters.length ? starters : DEFAULT_WIDGET_PREVIEW.starters,
    placement: placementRight ? "right" : "left",
    branding,
    supportName,
  };
}

function wireWidgetSettings(
  root: HTMLElement,
  openOverlay: (kind: Exclude<SandboxOverlay, null>) => void,
  setWidgetPreview: (appearance: WidgetPreviewAppearance) => void,
) {
  const settingsRoot = root.querySelector<HTMLElement>('[data-settings="true"]');
  if (!settingsRoot) return;

  wireWorkspaceSettingsNav(settingsRoot);

  const page =
    settingsRoot.querySelector<HTMLElement>(".workspace-page .md-scroll-page") ||
    settingsRoot.querySelector<HTMLElement>(".md-scroll-page");
  const title = page?.querySelector("h1")?.textContent || "";
  if (!page || !title.includes("App Settings")) return;

  const tablist = settingsRoot.querySelector<HTMLElement>('.md-page-tabs [role="tablist"]');
  const appearancePanel = page.querySelector<HTMLElement>(".md-pinned-card");
  if (!tablist || !appearancePanel) return;

  if (!appearancePanel.dataset.widgetPanel) {
    appearancePanel.dataset.widgetPanel = "appearance";
  }

  const captureAppearanceHtml = (panel: HTMLElement) => {
    const clone = panel.cloneNode(true) as HTMLElement;
    clone.querySelectorAll<HTMLElement>("[data-wired]").forEach((el) => {
      delete el.dataset.wired;
    });
    delete clone.dataset.wired;
    return clone.outerHTML;
  };

  let appearanceHtml = captureAppearanceHtml(appearancePanel);
  let activeTab = "Appearance";
  let placementRight = true;
  let branding = true;

  const openPreview = () => {
    const appearance = readWidgetPreviewAppearance(page, placementRight, branding);
    setWidgetPreview(appearance);
    openOverlay("widget-preview");
  };

  const setTabState = (label: string) => {
    tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((tab) => {
      const selected = (tab.textContent || "").trim() === label;
      tab.setAttribute("aria-selected", selected ? "true" : "false");
      tab.tabIndex = selected ? 0 : -1;
    });
  };

  const wirePanelControls = (panel: HTMLElement) => {
    panel.querySelectorAll<HTMLButtonElement>('[role="switch"]').forEach((sw) => {
      if (sw.dataset.wired === "1") return;
      sw.dataset.wired = "1";
      const switchLabel = (sw.getAttribute("aria-label") || "").trim();
      const checked = sw.getAttribute("aria-checked") === "true";
      if (switchLabel === "Widget on the Right") placementRight = checked;
      if (switchLabel === "Powered by TruHuddle") branding = checked;
      sw.addEventListener("click", (event) => {
        event.preventDefault();
        const on = sw.getAttribute("aria-checked") === "true";
        const next = !on;
        sw.setAttribute("aria-checked", next ? "true" : "false");
        if (switchLabel === "Widget on the Right") placementRight = next;
        if (switchLabel === "Powered by TruHuddle") branding = next;
        if (panel.dataset.widgetPanel === "appearance") {
          appearanceHtml = captureAppearanceHtml(panel);
        }
      });
    });

    panel.querySelectorAll<HTMLElement>("[data-widget-action]").forEach((el) => {
      if (el.dataset.wired === "1") return;
      el.dataset.wired = "1";
      el.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        const action = el.dataset.widgetAction || "";
        if (action === "save") {
          flashControl(el, "Widget settings saved");
          return;
        }
        if (action === "analyze") {
          flashControl(el, "Analysis ready");
          return;
        }
        if (action === "preview") {
          openPreview();
          return;
        }
        const labels: Record<string, string> = {
          security: "Security opens here",
          availability: "Hours open here",
          activity: "Activity opens here",
          "chat-preferences": "Preferences open here",
          language: "Language opens here",
          "launcher-icon": "Launcher opens here",
        };
        flashControl(el, labels[action] || "Opens here");
      });
    });

    // Appearance dump buttons without data-widget-action yet
    panel.querySelectorAll<HTMLButtonElement>("button").forEach((btn) => {
      if (btn.dataset.wired === "1") return;
      const label = (btn.textContent || "").replace(/\s+/g, " ").trim();
      if (label === "Save Changes") {
        btn.dataset.wired = "1";
        btn.dataset.widgetAction = "save";
        btn.addEventListener("click", (event) => {
          event.preventDefault();
          flashControl(btn, "Widget settings saved");
        });
        return;
      }
      if (label === "Analyze widget") {
        btn.dataset.wired = "1";
        btn.dataset.widgetAction = "analyze";
        btn.addEventListener("click", (event) => {
          event.preventDefault();
          flashControl(btn, "Analysis ready");
        });
        return;
      }
      if (label === "Preview widget") {
        btn.dataset.wired = "1";
        btn.dataset.widgetAction = "preview";
        btn.addEventListener("click", (event) => {
          event.preventDefault();
          openPreview();
        });
        return;
      }
      if (label === "Add a start message" || label === "Add a suggested message") {
        btn.dataset.wired = "1";
        btn.addEventListener("click", (event) => {
          event.preventDefault();
          flashControl(btn, "Message added");
        });
        return;
      }
      if (label === "Widget languageSet the widget language and how AI replies to other languages.") {
        btn.dataset.wired = "1";
        btn.addEventListener("click", (event) => {
          event.preventDefault();
          flashControl(btn, "Language opens here");
        });
        return;
      }
      if (label === "Launcher iconChoose the icon customers use to open chat.") {
        btn.dataset.wired = "1";
        btn.addEventListener("click", (event) => {
          event.preventDefault();
          flashControl(btn, "Launcher opens here");
        });
        return;
      }
      if (label === "light" || label === "dark" || label === "system") {
        btn.dataset.wired = "1";
        btn.addEventListener("click", (event) => {
          event.preventDefault();
          const group = btn.parentElement;
          group?.querySelectorAll<HTMLButtonElement>("button").forEach((peer) => {
            const mark = peer.querySelector("span.size-5, span.size-5");
            if (!(mark instanceof HTMLElement)) return;
            const active = peer === btn;
            mark.classList.toggle("border-brand-primary", active);
            mark.classList.toggle("text-brand-primary", active);
            mark.classList.toggle("text-transparent", !active);
            mark.classList.toggle("border-line", !active);
            if (active) {
              mark.innerHTML =
                '<svg xmlns="http://www.w3.org/2000/svg" width="14" height="14" viewBox="0 0 24 24" fill="none" color="currentColor"><path d="M20 6L9 17l-5-5" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"></path></svg>';
            } else {
              mark.innerHTML = "";
            }
          });
          if (panel.dataset.widgetPanel === "appearance") {
            appearanceHtml = captureAppearanceHtml(panel);
          }
        });
        return;
      }
      if (label.startsWith("Reset")) {
        btn.dataset.wired = "1";
        btn.addEventListener("click", (event) => {
          event.preventDefault();
          const section = btn.closest("section");
          const range = section?.querySelector<HTMLInputElement>('input[type="range"]');
          const color = section?.querySelector<HTMLInputElement>('input[type="color"]');
          if (range) {
            range.value = range.defaultValue || range.value;
            range.dispatchEvent(new Event("input", { bubbles: true }));
          }
          if (color) {
            color.value = color.defaultValue || color.value;
            color.dispatchEvent(new Event("input", { bubbles: true }));
          }
          flashControl(btn, "Reset");
          window.setTimeout(() => {
            if (panel.dataset.widgetPanel === "appearance") {
              appearanceHtml = captureAppearanceHtml(panel);
            }
          }, 0);
        });
      }
    });

    panel.querySelectorAll<HTMLInputElement>('input[type="range"]').forEach((range) => {
      if (range.dataset.wired === "1") return;
      range.dataset.wired = "1";
      const sync = () => {
        const min = Number(range.min || 0);
        const max = Number(range.max || 100);
        const value = Number(range.value);
        const pct = max === min ? 0 : ((value - min) / (max - min)) * 100;
        const wrap = range.closest<HTMLElement>("[style*='--slider-progress'], .relative, section");
        const styled = range.parentElement;
        if (styled?.style) styled.style.setProperty("--slider-progress", `${pct}%`);
        else if (wrap?.style) wrap.style.setProperty("--slider-progress", `${pct}%`);
      };
      range.addEventListener("input", sync);
      sync();
    });
  };

  const showPanel = (label: string) => {
    activeTab = label;
    setTabState(label);
    const current = page.querySelector<HTMLElement>(".md-pinned-card");
    if (!current) return;

    if (current.dataset.widgetPanel === "appearance") {
      appearanceHtml = captureAppearanceHtml(current);
    }

    if (label === "Appearance") {
      current.outerHTML = appearanceHtml;
    } else if (label === "Features") {
      current.outerHTML = WIDGET_FEATURES_HTML;
    } else if (label === "Configurations") {
      current.outerHTML = WIDGET_CONFIGURATIONS_HTML;
    } else {
      return;
    }

    const next = page.querySelector<HTMLElement>(".md-pinned-card");
    if (next) wirePanelControls(next);
  };

  tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((tab) => {
    if (tab.dataset.wired === "1") return;
    tab.dataset.wired = "1";
    tab.addEventListener("click", (event) => {
      event.preventDefault();
      const label = (tab.textContent || "").trim();
      if (!label || label === activeTab) return;
      showPanel(label);
    });
  });

  // Preview sits outside the pinned card
  page.querySelectorAll<HTMLButtonElement>("button").forEach((btn) => {
    if (btn.dataset.wired === "1") return;
    const label = (btn.textContent || "").replace(/\s+/g, " ").trim();
    if (label !== "Preview widget") return;
    btn.dataset.wired = "1";
    btn.dataset.widgetAction = "preview";
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      openPreview();
    });
  });

  wirePanelControls(appearancePanel);
  setTabState("Appearance");
}

function wireIntegrations(root: HTMLElement) {
  const page = root.querySelector<HTMLElement>(".md-page.md-inset-page");
  if (!page || !page.querySelector("h1")?.textContent?.includes("Integrations")) return;

  page.querySelectorAll<HTMLAnchorElement>("a[data-integration-action]").forEach((link) => {
    if (link.dataset.wired === "1") return;
    link.dataset.wired = "1";
    link.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const action = link.dataset.integrationAction || "";
      const label = (link.textContent || "").replace(/\s+/g, " ").trim() || "Settings";
      const prev = link.innerHTML;
      const flash =
        action === "open-store"
          ? "App Store opens here when connected"
          : `${label} opens here when connected`;
      link.textContent = flash;
      window.setTimeout(() => {
        link.innerHTML = prev;
      }, 1600);
    });
  });
}

function flashControl(el: HTMLElement, message: string, ms = 1400) {
  const prev = el.innerHTML;
  el.textContent = message;
  window.setTimeout(() => {
    el.innerHTML = prev;
  }, ms);
}

function wireAgents(root: HTMLElement) {
  const page =
    root.querySelector<HTMLElement>(".md-agent-directory")?.closest<HTMLElement>(".md-page") ||
    root.querySelector<HTMLElement>(".md-page");
  const title = page?.querySelector("h1")?.textContent || "";
  if (!page || !title.includes("AI Agents")) return;

  page.querySelectorAll<HTMLElement>("[data-agents-action]").forEach((el) => {
    if (el.dataset.wired === "1") return;
    el.dataset.wired = "1";
    el.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const action = el.dataset.agentsAction || "";
      if (action === "create-agent") {
        flashControl(el, "Agent builder opens here");
        return;
      }
      if (action === "knowledge-base") {
        flashControl(el, "Knowledge Base opens here");
      }
    });
  });
}

const CLOUD_FOLDER_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" color="currentColor" data-icon-style="stroke-rounded"><path d="M13.6656 6.49446H16C18.8284 6.49446 20.2426 6.49446 21.1213 7.37314C22 8.25182 22 9.66603 22 12.4945V14.5C22 17.3284 22 18.7426 21.1213 19.6213C20.2426 20.5 18.8284 20.5 16 20.5H8C5.17157 20.5 3.75736 20.5 2.87868 19.6213C2 18.7426 2 17.3284 2 14.5V8.99183C2 6.65409 2 5.48521 2.61604 4.67881C2.7778 4.46706 2.96706 4.2778 3.17881 4.11604C3.98521 3.5 5.15409 3.5 7.49183 3.5C8.16633 3.5 8.50358 3.5 8.81392 3.60442C8.8976 3.63257 8.97932 3.66623 9.05854 3.70518C9.35239 3.84965 9.59179 4.08719 10.0706 4.56227L10.8483 5.33389C11.4254 5.9066 11.714 6.19295 12.08 6.3437C12.446 6.49446 12.8525 6.49446 13.6656 6.49446Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`;

const CLOUD_FILE_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" color="currentColor" data-icon-style="stroke-rounded"><path d="M15 2.5V4C15 5.41421 15 6.12132 15.4393 6.56066C15.8787 7 16.5858 7 18 7H19.5" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><path d="M4 16V8C4 5.17157 4 3.75736 4.87868 2.87868C5.75736 2 7.17157 2 10 2H11.1716C11.702 2 11.9672 2 12.2071 2.07612C12.447 2.15224 12.6519 2.29854 13.0607 2.59116L14.5 3.5C15.3464 4.10428 15.7697 4.40642 16.2441 4.56057C16.3779 4.60407 16.5146 4.6362 16.6535 4.65655C17.1464 4.72871 17.6389 4.64792 18.6238 4.48634C19.1698 4.39675 19.4428 4.35196 19.6606 4.42556C19.9322 4.51728 20.1532 4.73825 20.2449 5.0099C20.3185 5.22765 20.2737 5.50067 20.1841 6.04672L19.7755 8.52572C19.5854 9.6802 19.4903 10.2574 19.2219 10.6952C18.9855 11.0807 18.6557 11.3915 18.2561 11.6033C17.8023 11.8439 17.2183 11.9013 16.0503 12.0162L13.5 12.25" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><path d="M4 14C4 12.1144 4 11.1716 4.58579 10.5858C5.17157 10 6.11438 10 8 10H9.5C11.3856 10 12.3284 10 12.9142 10.5858C13.5 11.1716 13.5 12.1144 13.5 14V16C13.5 17.8856 13.5 18.8284 12.9142 19.4142C12.3284 20 11.3856 20 9.5 20H8C6.11438 20 5.17157 20 4.58579 19.4142C4 18.8284 4 17.8856 4 16V14Z" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><path d="M13.5 16.5H16.5C18.3856 16.5 19.3284 16.5 19.9142 15.9142C20.5 15.3284 20.5 14.3856 20.5 12.5V12" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`;

const CLOUD_AUDIO_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" color="currentColor" data-icon-style="stroke-rounded"><path d="M12 4V16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><path d="M9 7V16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><path d="M15 9V16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><path d="M6 11V16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><path d="M18 12V16" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path><circle cx="12" cy="18.5" r="1.5" stroke="currentColor" stroke-width="1.5"></circle></svg>`;

const CLOUD_CHEVRON = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" color="currentColor" class="shrink-0 text-text-400" data-icon-style="stroke-rounded"><path d="M9.00005 6C9.00005 6 15 10.4189 15 12C15 13.5812 9 18 9 18" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`;

const CLOUD_REFRESH_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" color="currentColor" data-icon-style="stroke-rounded"><path d="M20.0092 2V5.13219C20.0092 5.42605 19.6418 5.55908 19.4537 5.33333C17.6226 3.2875 14.9617 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C17.5228 22 22 17.5228 22 12" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>`;

const CLOUD_DELETE_ICON = `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" color="currentColor" data-icon-style="stroke-rounded"><path d="M19.5 5.5L18.8803 15.5251C18.7219 18.0864 18.6428 19.3671 18.0008 20.2879C17.6833 20.7431 17.2747 21.1273 16.8007 21.416C15.8421 22 14.559 22 11.9927 22C9.42312 22 8.1383 22 7.17905 21.4149C6.7048 21.1257 6.296 20.7408 5.97868 20.2848C5.33688 19.3626 5.25945 18.0801 5.10461 15.5152L4.5 5.5" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"></path><path d="M3 5.5H21M16.0557 5.5L15.3731 4.09173C14.9196 3.15626 14.6928 2.68852 14.3017 2.39681C14.215 2.3321 14.1231 2.27454 14.027 2.2247C13.5939 2 13.0741 2 12.0345 2C10.9688 2 10.436 2 9.99568 2.23412C9.8971 2.28654 9.80274 2.34708 9.71427 2.41511C9.31664 2.72064 9.10063 3.20533 8.66862 4.17472L8.05286 5.5" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"></path><path d="M9.5 16.5V10.5M14.5 16.5V10.5" stroke="currentColor" stroke-linecap="round" stroke-width="1.5"></path></svg>`;

type CloudFile = {
  name: string;
  size: string;
  kind: "image" | "audio" | "other" | "archive";
  usedBy: string;
  href?: string;
  hrefLabel?: string;
  dateLabel?: string;
};
type CloudFolder = {
  id: string;
  name: string;
  kinds: Array<"image" | "audio" | "other" | "archive">;
  summary: string;
  files: CloudFile[];
};

const CLOUD_FOLDERS: CloudFolder[] = [
  {
    id: "workspace-images",
    name: "Workspace images",
    kinds: ["image"],
    summary: "2 files · 286 KB",
    files: [
      {
        name: "Launcher image",
        size: "142 KB",
        kind: "image",
        usedBy: "Widget settings",
        href: "/widget",
        hrefLabel: "Open settings",
        dateLabel: "Dec 12, 2026",
      },
      {
        name: "Workspace logo",
        size: "144 KB",
        kind: "image",
        usedBy: "Profile & organization",
        href: "/settings",
        hrefLabel: "Open settings",
        dateLabel: "Nov 3, 2026",
      },
    ],
  },
  {
    id: "conversation-attachments",
    name: "Conversation attachments",
    kinds: ["image", "other"],
    summary: "4 files · 742 KB",
    files: [
      {
        name: "Conversation image",
        size: "214 KB",
        kind: "image",
        usedBy: "Noah Williams",
        href: "/inbox",
        hrefLabel: "Noah Williams",
        dateLabel: "Dec 28, 2026",
      },
      {
        name: "Conversation image",
        size: "188 KB",
        kind: "image",
        usedBy: "Hana Reyes",
        href: "/inbox",
        hrefLabel: "Hana Reyes",
        dateLabel: "Dec 21, 2026",
      },
      {
        name: "Conversation image",
        size: "156 KB",
        kind: "image",
        usedBy: "Incoming conversation",
        href: "/inbox",
        hrefLabel: "Open conversation",
        dateLabel: "Dec 18, 2026",
      },
      {
        name: "Conversation archive",
        size: "184 KB",
        kind: "archive",
        usedBy: "Amara Johnson",
        dateLabel: "Dec 4, 2026",
      },
    ],
  },
  {
    id: "call-menu-recordings",
    name: "Call menu recordings",
    kinds: ["audio"],
    summary: "1 file · 591 KB",
    files: [
      {
        name: "Call menu recording",
        size: "591 KB",
        kind: "audio",
        usedBy: "Call system",
        href: "/call-system",
        hrefLabel: "Open settings",
        dateLabel: "Nov 19, 2026",
      },
    ],
  },
  {
    id: "contact-photos",
    name: "Contact photos",
    kinds: ["image"],
    summary: "0 files · 0 KB",
    files: [],
  },
  {
    id: "unused-images",
    name: "Unused images",
    kinds: ["image"],
    summary: "0 files · 0 KB",
    files: [],
  },
];

function cloudFileIcon(kind: CloudFile["kind"]) {
  if (kind === "audio") return CLOUD_AUDIO_ICON;
  if (kind === "image") return ICON.photo;
  return CLOUD_FILE_ICON;
}

function cloudFileTone(kind: CloudFile["kind"]) {
  if (kind === "audio") return "bg-success-soft text-success";
  if (kind === "archive") return "bg-tertiary-container text-on-tertiary-container";
  return "bg-[var(--ui-message-ai)] text-[var(--ui-on-message-ai)]";
}

function wireCloud(
  root: HTMLElement,
  openOverlay: (kind: Exclude<SandboxOverlay, null>) => void,
) {
  const page = root.querySelector<HTMLElement>(".md-page.md-scroll-page");
  const title = page?.querySelector("h1")?.textContent || "";
  if (!page || !title.includes("Cloud files")) return;

  const summary = page.querySelector<HTMLElement>(".md-files-summary");
  const listSection = page.querySelector<HTMLElement>(".md-files-list");
  if (!listSection) return;

  const foldersHtml = listSection.innerHTML;
  let activeFilter: "All" | "Images" | "Audio" = "All";
  let openFolderId: string | null = null;

  const heading = page.querySelector<HTMLElement>(".md-page-heading");
  const titleEl = heading?.querySelector("h1");
  const subtitleEl = heading?.querySelector("p");
  const backToWorkspace = heading?.querySelector<HTMLAnchorElement>('a[aria-label="Back to workspace"]');
  const defaultTitle = titleEl?.textContent || "Cloud files";
  const defaultSubtitle =
    subtitleEl?.textContent || "Manage contact photos, profile images and workspace storage.";

  const matchesFilter = (folder: CloudFolder) => {
    if (activeFilter === "All") return true;
    if (activeFilter === "Images") return folder.kinds.includes("image");
    return folder.kinds.includes("audio");
  };

  const setTabs = () => {
    page.querySelectorAll<HTMLButtonElement>('.md-cloud-tabs [role="tab"]').forEach((tab) => {
      const label = (tab.textContent || "").trim() as typeof activeFilter;
      const selected = label === activeFilter;
      tab.setAttribute("aria-selected", selected ? "true" : "false");
      tab.tabIndex = selected ? 0 : -1;
    });
  };

  const renderFolders = () => {
    openFolderId = null;
    if (titleEl) titleEl.textContent = defaultTitle;
    if (subtitleEl) subtitleEl.textContent = defaultSubtitle;
    if (backToWorkspace) backToWorkspace.style.display = "";
    if (summary) summary.style.display = "";
    listSection.innerHTML = foldersHtml;
    setTabs();

    const list = listSection.querySelector<HTMLElement>(".md-lined-list");
    if (!list) return;

    const visible = CLOUD_FOLDERS.filter(matchesFilter);
    list.innerHTML = visible
      .map(
        (folder) => `<button type="button" data-cloud-folder="${folder.id}" class="w-full flex items-center gap-2.5 min-w-0 py-2 px-2.5 text-left enabled:hover:bg-subtle rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"><span class="size-8 rounded-lg flex items-center justify-center shrink-0 bg-[var(--ui-message-ai)] text-[var(--ui-on-message-ai)]">${CLOUD_FOLDER_ICON}</span><span class="min-w-0 flex-1"><span class="block truncate text-base text-foreground">${escapeHtml(folder.name)}</span><span class="block mt-1 text-sm text-text-500">${escapeHtml(folder.summary)}</span></span><span class="shrink-0 text-text-400">${CLOUD_CHEVRON}</span></button>`,
      )
      .join("");

    if (visible.length === 0) {
      list.innerHTML = `<p class="py-12 text-center text-sm text-text-400">No folders for this filter.</p>`;
    }

    const pageLabel = listSection.querySelector<HTMLElement>(".md-pagination > span");
    if (pageLabel) {
      pageLabel.textContent = visible.length === 0 ? "No folders" : "Page 1 of 1";
    }

    list.querySelectorAll<HTMLButtonElement>("[data-cloud-folder]").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.dataset.cloudFolder || "";
        const folder = CLOUD_FOLDERS.find((item) => item.id === id);
        if (folder) renderFolder(folder);
      });
    });

    wireFolderChrome();
  };

  const renderFolder = (folder: CloudFolder) => {
    openFolderId = folder.id;
    if (titleEl) titleEl.textContent = folder.name;
    if (subtitleEl) subtitleEl.textContent = folder.summary;
    if (backToWorkspace) backToWorkspace.style.display = "none";
    if (summary) summary.style.display = "none";

    const files = folder.files.filter((file) => {
      if (activeFilter === "All") return true;
      if (activeFilter === "Images") return file.kind === "image";
      return file.kind === "audio";
    });

    const tab = (label: typeof activeFilter) =>
      `<button type="button" role="tab" aria-selected="${activeFilter === label ? "true" : "false"}" tabindex="${activeFilter === label ? 0 : -1}">${label}</button>`;
    const backSmall = ICON.back.replace('width="20" height="20"', 'width="14" height="14"');
    const nextSmall = CLOUD_CHEVRON.replace('width="18" height="18"', 'width="14" height="14"');
    const backIcon = ICON.back.replace('width="20" height="20"', 'width="16" height="16"');
    const folderTitle = activeFilter === "Images" ? "Images" : activeFilter === "Audio" ? "Audio" : folder.name;
    const fileRows =
      files.length === 0
        ? `<p class="py-12 text-center text-sm text-text-400">No files here yet.</p>`
        : files
            .map((file) => {
              const link =
                file.href && file.hrefLabel
                  ? `<div class="mt-2 space-y-1"><div class="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs"><a href="${escapeHtml(file.href)}" class="md-button truncate max-w-full" data-variant="outline">${escapeHtml(file.hrefLabel)}</a></div></div>`
                  : "";
              const archive =
                file.kind === "archive"
                  ? `<button type="button" class="rounded-full bg-subtle px-4 py-2 text-sm text-brand-primary" data-cloud-archive>View archive</button>`
                  : "";
              const deleteBtn =
                file.kind === "image" || file.kind === "audio"
                  ? `<button type="button" aria-label="Delete image" title="Delete image" class="p-2 text-text-400 hover:text-text-700 disabled:opacity-30" data-cloud-delete>${CLOUD_DELETE_ICON}</button>`
                  : "";
              return `<div class="px-2.5 py-2 flex items-start gap-2.5 min-w-0"><div class="size-8 rounded-lg overflow-hidden shrink-0 flex items-center justify-center ${cloudFileTone(file.kind)}">${cloudFileIcon(file.kind)}</div><div class="flex-1 min-w-0"><p class="text-base text-foreground truncate">${escapeHtml(file.name)}</p><p class="text-xs text-text-400 mt-1">${escapeHtml(file.size)} · ${escapeHtml(file.dateLabel || file.usedBy)}</p>${link}</div>${archive}${deleteBtn}</div>`;
            })
            .join("");

    listSection.innerHTML = `<div class="flex items-center justify-between gap-4 mb-6 flex-wrap"><div class="min-w-0 flex items-center gap-3"><button type="button" data-cloud-back aria-label="Back to folders" class="size-8 rounded-full border border-line flex items-center justify-center shrink-0">${backIcon}</button><h2 class="text-xl text-foreground truncate">${escapeHtml(folderTitle)}</h2></div><div class="md-files-controls"><div class="md-page-tabs md-cloud-tabs"><div role="tablist" aria-label="File types">${tab("All")}${tab("Images")}${tab("Audio")}</div></div><button type="button" aria-label="Refresh files" title="Refresh files" class="md-icon-button text-text-400 ml-auto" data-cloud-refresh>${CLOUD_REFRESH_ICON}</button></div></div><div class="md-scroll-region md-lined-list">${fileRows}</div><nav class="md-pagination flex items-center justify-between pt-4 mt-auto gap-3 shrink-0" aria-label="Pagination"><span class="text-sm text-text-400 tracking-wide">${files.length === 0 ? "No files" : "Page 1 of 1"}</span><div class="flex items-center gap-2"><button type="button" aria-label="Previous page" disabled class="size-8 rounded-full text-foreground hover:bg-subtle disabled:opacity-30 disabled:cursor-not-allowed transition-all outline-none">${backSmall}</button><button type="button" aria-label="Next page" disabled class="size-8 rounded-full text-foreground hover:bg-subtle disabled:opacity-30 disabled:cursor-not-allowed transition-all outline-none">${nextSmall}</button></div></nav>`;

    listSection.querySelector<HTMLButtonElement>("[data-cloud-back]")?.addEventListener("click", () => {
      renderFolders();
    });
    listSection.querySelectorAll<HTMLButtonElement>("[data-cloud-archive]").forEach((btn) => {
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        flashControl(btn, "Archive opens here");
      });
    });
    listSection.querySelectorAll<HTMLButtonElement>("[data-cloud-delete]").forEach((btn) => {
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        flashControl(btn, "Sandbox preview. Files are not deleted.");
      });
    });
    wireFolderChrome();
  };

  const wireFolderChrome = () => {
    page.querySelectorAll<HTMLButtonElement>('.md-cloud-tabs [role="tab"]').forEach((tab) => {
      if (tab.dataset.wired === "cloud-tab") return;
      tab.dataset.wired = "cloud-tab";
      tab.addEventListener("click", (event) => {
        event.preventDefault();
        const label = (tab.textContent || "").trim();
        if (label !== "All" && label !== "Images" && label !== "Audio") return;
        activeFilter = label;
        const folder = CLOUD_FOLDERS.find((item) => item.id === openFolderId);
        if (folder) renderFolder(folder);
        else renderFolders();
      });
    });

    page.querySelectorAll<HTMLButtonElement>('[aria-label="Refresh files"], [data-cloud-refresh]').forEach((btn) => {
      if (btn.dataset.wired === "cloud-refresh") return;
      btn.dataset.wired = "cloud-refresh";
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        const folder = CLOUD_FOLDERS.find((item) => item.id === openFolderId);
        if (folder) renderFolder(folder);
        else renderFolders();
        flashControl(btn, "Refreshed");
      });
    });
  };

  page.querySelectorAll<HTMLButtonElement>("button").forEach((btn) => {
    const label = (btn.textContent || "").replace(/\s+/g, " ").trim();
    if (label !== "Clear unused files" || btn.dataset.wired === "cloud-clear") return;
    btn.dataset.wired = "cloud-clear";
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openOverlay("cloud-clear");
    });
  });

  renderFolders();
}

function wireBilling(
  root: HTMLElement,
  openOverlay: (kind: Exclude<SandboxOverlay, null>) => void,
) {
  const page = root.querySelector<HTMLElement>(".md-page.md-scroll-page");
  const title = page?.querySelector("h1")?.textContent || "";
  if (!page || !title.includes("Billing")) return;

  page.querySelectorAll<HTMLElement>("[data-billing-action]").forEach((el) => {
    if (el.dataset.wired === "1") return;
    el.dataset.wired = "1";
    el.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const action = el.dataset.billingAction || "";
      if (action === "fund" || action === "topup") {
        openOverlay("billing-fund");
        return;
      }
      if (action === "usage") {
        openOverlay("billing-usage");
        return;
      }
      if (action === "plan") {
        openOverlay("billing-plan");
        return;
      }
      if (action === "refresh") {
        flashControl(el, "Billing refreshed.");
        return;
      }
      flashControl(el, "Opens here");
    });
  });
}

function wireSupport(root: HTMLElement) {
  const page = root.querySelector<HTMLElement>(".md-page.md-scroll-page");
  const title = page?.querySelector("h1")?.textContent || "";
  if (!page || !title.includes("Request features")) return;

  const form = page.querySelector<HTMLFormElement>("[data-support-form]");
  if (form && form.dataset.wired !== "1") {
    form.dataset.wired = "1";
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const titleInput = form.querySelector<HTMLInputElement>("#feature-title");
      const details = form.querySelector<HTMLTextAreaElement>("#feature-details");
      const submit = form.querySelector<HTMLElement>('[data-support-action="submit"]');
      if (!titleInput?.value.trim()) {
        titleInput?.focus();
        return;
      }
      if (submit) flashControl(submit, "Request submitted");
      titleInput.value = "";
      if (details) details.value = "";
    });
  }

  page.querySelectorAll<HTMLElement>('[data-support-action="vote"]').forEach((el) => {
    if (el.dataset.wired === "1") return;
    el.dataset.wired = "1";
    el.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      const text = (el.textContent || "").replace(/\s+/g, " ").trim();
      const match = text.match(/(\d+)/);
      const next = match ? Number(match[1]) + 1 : 1;
      const label = el.querySelector(".inline-flex") || el;
      label.textContent = `Upvoted · ${next}`;
    });
  });
}

function wireCallSystem(root: HTMLElement) {
  const page = root.querySelector<HTMLElement>(".md-page.md-scroll-page");
  const title = page?.querySelector("h1")?.textContent || "";
  if (!page || !title.includes("Call system")) return;

  const form = page.querySelector<HTMLFormElement>("[data-call-system-form]");
  if (form && form.dataset.wired !== "1") {
    form.dataset.wired = "1";
    form.addEventListener("submit", (event) => {
      event.preventDefault();
      const save = form.querySelector<HTMLElement>('[data-call-system-action="save"]');
      if (save) flashControl(save, "Call settings saved");
    });
  }

  page.querySelectorAll<HTMLElement>("[data-call-system-action]").forEach((el) => {
    if (el.dataset.wired === "1") return;
    el.dataset.wired = "1";
    el.addEventListener("click", (event) => {
      const action = el.dataset.callSystemAction || "";
      if (action === "preview") {
        event.preventDefault();
        event.stopPropagation();
        const welcome =
          page.querySelector<HTMLTextAreaElement>("#call-welcome-message")?.value.trim() ||
          "Greeting preview";
        flashControl(el, welcome.slice(0, 42) + (welcome.length > 42 ? "…" : ""), 2200);
      }
    });
  });
}

function wireDeveloper(root: HTMLElement) {
  const page = root.querySelector<HTMLElement>(".md-page.md-scroll-page");
  const title = page?.querySelector("h1")?.textContent || "";
  if (!page || !title.includes("Developer Settings")) return;

  const webhook = page.querySelector<HTMLInputElement>("#developer-webhook-url");
  const publicKey = page.querySelector<HTMLInputElement>("#developer-public-key");
  const verifyBtn = page.querySelector<HTMLButtonElement>('[data-developer-action="verify-webhook"]');

  const syncVerify = () => {
    if (!verifyBtn || !webhook) return;
    const value = webhook.value.trim();
    const ok = /^https:\/\/\S+$/i.test(value);
    verifyBtn.disabled = !ok;
  };

  if (webhook && webhook.dataset.wired !== "1") {
    webhook.dataset.wired = "1";
    webhook.addEventListener("input", syncVerify);
    webhook.addEventListener("change", syncVerify);
  }
  syncVerify();

  page.querySelectorAll<HTMLElement>("[data-developer-action]").forEach((el) => {
    if (el.dataset.wired === "1") return;
    el.dataset.wired = "1";
    el.addEventListener("click", (event) => {
      const action = el.dataset.developerAction || "";
      if (el instanceof HTMLAnchorElement || action === "docs" || action === "preview-sandbox") {
        event.preventDefault();
        event.stopPropagation();
      }

      if (action === "verify-webhook") {
        event.preventDefault();
        if (!(el instanceof HTMLButtonElement) || el.disabled) return;
        flashControl(el, "Webhook saved");
        return;
      }
      if (action === "generate-secret") {
        event.preventDefault();
        flashControl(el, "Secret generated");
        return;
      }
      if (action === "remove-webhook") {
        event.preventDefault();
        if (webhook) webhook.value = "";
        syncVerify();
        flashControl(el, "Webhook removed");
        return;
      }
      if (action === "generate-keys") {
        event.preventDefault();
        if (publicKey) {
          const suffix = Math.random().toString(16).slice(2, 10);
          publicKey.value = `pk_live_northstar_${suffix}`;
        }
        flashControl(el, "Keys generated");
        return;
      }
      if (action === "toggle-data-access" || action === "toggle-mcp-changes") {
        event.preventDefault();
        if (!(el instanceof HTMLButtonElement) || el.disabled) return;
        const on = el.getAttribute("aria-checked") === "true";
        el.setAttribute("aria-checked", on ? "false" : "true");
        return;
      }
      if (action === "copy-code") {
        event.preventDefault();
        event.stopPropagation();
        const pre = page.querySelector("pre, code");
        const text = pre?.textContent?.trim() || "";
        const done = () => flashControl(el, "Copied");
        if (text && navigator.clipboard?.writeText) {
          void navigator.clipboard.writeText(text).then(done).catch(done);
        } else {
          done();
        }
        return;
      }
      if (action === "docs" || action === "preview-sandbox") {
        flashControl(el, action === "docs" ? "Docs open here" : "Sandbox opens here");
      }
    });
  });
}

function wireSettings(root: HTMLElement) {
  const settingsRoot = root.querySelector<HTMLElement>('[data-settings="true"]');
  if (!settingsRoot) return;

  wireWorkspaceSettingsNav(settingsRoot);

  const page = settingsRoot.querySelector<HTMLElement>(".workspace-page .md-scroll-page") ||
    settingsRoot.querySelector<HTMLElement>(".md-scroll-page");
  const pageTitle = page?.querySelector("h1")?.textContent || "";
  if (pageTitle.includes("App Settings")) return;

  const tablist = settingsRoot.querySelector<HTMLElement>('.md-page-tabs [role="tablist"]');
  const profilePanel = settingsRoot.querySelector<HTMLElement>(".md-pinned-card");
  if (!page || !tablist || !profilePanel) return;
  const hasProfileTab = Array.from(tablist.querySelectorAll('[role="tab"]')).some(
    (tab) => (tab.textContent || "").trim() === "Profile",
  );
  if (!hasProfileTab) return;

  if (!profilePanel.dataset.settingsPanel) {
    profilePanel.dataset.settingsPanel = "profile";
  }

  const captureProfileHtml = (panel: HTMLElement) => {
    const clone = panel.cloneNode(true) as HTMLElement;
    clone.querySelectorAll<HTMLElement>("[data-wired]").forEach((el) => {
      delete el.dataset.wired;
    });
    delete clone.dataset.wired;
    return clone.outerHTML;
  };

  let profileHtml = captureProfileHtml(profilePanel);
  let activeTab = "Profile";

  const setTabState = (label: string) => {
    tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((tab) => {
      const selected = (tab.textContent || "").trim() === label;
      tab.setAttribute("aria-selected", selected ? "true" : "false");
      tab.tabIndex = selected ? 0 : -1;
    });
  };

  const showPanel = (label: string) => {
    activeTab = label;
    setTabState(label);
    const current = page.querySelector<HTMLElement>(".md-pinned-card");
    if (!current) return;

    if (label === "Profile") {
      current.outerHTML = profileHtml;
      const next = page.querySelector<HTMLElement>('.md-pinned-card[data-settings-panel="profile"]');
      if (next) wireProfileForm(next);
      return;
    }

    if (label === "Members") {
      if (current.dataset.settingsPanel === "profile") profileHtml = captureProfileHtml(current);
      current.outerHTML = SETTINGS_MEMBERS_HTML;
      return;
    }

    if (label === "Organization") {
      if (current.dataset.settingsPanel === "profile") profileHtml = captureProfileHtml(current);
      current.outerHTML = SETTINGS_ORG_HTML;
      const orgForm = page.querySelector<HTMLFormElement>("[data-settings-org-form]");
      if (orgForm && orgForm.dataset.wired !== "1") {
        orgForm.dataset.wired = "1";
        orgForm.addEventListener("submit", (event) => {
          event.preventDefault();
          const btn = orgForm.querySelector<HTMLButtonElement>('button[type="submit"]');
          if (!btn) return;
          const labelEl = btn.querySelector(".inline-flex") || btn;
          const prev = labelEl.textContent;
          labelEl.textContent = "Saved";
          window.setTimeout(() => {
            labelEl.textContent = prev || "Save organization";
          }, 1200);
        });
      }
    }
  };

  const wireProfileForm = (panel: HTMLElement) => {
    const form = panel.querySelector<HTMLFormElement>("form");
    if (!form) return;

    const first = form.querySelector<HTMLInputElement>('input[placeholder="First name"]');
    const last = form.querySelector<HTMLInputElement>('input[placeholder="Last name"]');
    const title = form.querySelector<HTMLInputElement>('input[placeholder^="e.g."]');
    const about = form.querySelector<HTMLTextAreaElement>("textarea");
    const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]');
    const deleteBtn = Array.from(form.querySelectorAll<HTMLButtonElement>("button")).find((btn) =>
      (btn.textContent || "").includes("Delete account"),
    );
    const avatarWrap = panel.querySelector<HTMLElement>(".relative.group.cursor-pointer");
    const fileInput = panel.querySelector<HTMLInputElement>('input[type="file"]');
    const avatarImg = panel.querySelector<HTMLImageElement>('img[alt="Member"]');

    const baseline = {
      first: first?.value ?? "",
      last: last?.value ?? "",
      title: title?.value ?? "",
      about: about?.value ?? "",
    };

    const syncSubmit = () => {
      if (!submit || !first || !last) return;
      const firstOk = SETTINGS_NAME_RE.test(first.value.trim());
      const lastOk = SETTINGS_NAME_RE.test(last.value.trim());
      const dirty =
        first.value !== baseline.first ||
        last.value !== baseline.last ||
        (title?.value ?? "") !== baseline.title ||
        (about?.value ?? "") !== baseline.about;
      submit.disabled = !(dirty && firstOk && lastOk);
    };

    if (form.dataset.wired !== "1") {
      form.dataset.wired = "1";
      form.addEventListener("input", syncSubmit);
      form.addEventListener("change", syncSubmit);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!submit || submit.disabled || !first || !last) return;
        baseline.first = first.value.trim();
        baseline.last = last.value.trim();
        baseline.title = title?.value ?? "";
        baseline.about = about?.value ?? "";
        first.value = baseline.first;
        last.value = baseline.last;
        const labelEl = submit.querySelector(".inline-flex") || submit;
        const prev = labelEl.textContent;
        labelEl.textContent = "Updated";
        submit.disabled = true;
        window.setTimeout(() => {
          labelEl.textContent = prev || "Update Identity";
          syncSubmit();
        }, 1200);
        profileHtml = captureProfileHtml(panel);
      });
    }

    if (deleteBtn && deleteBtn.dataset.wired !== "1") {
      deleteBtn.dataset.wired = "1";
      deleteBtn.addEventListener("click", (event) => {
        event.preventDefault();
        const ok = window.confirm(
          "Delete this account? You will be signed out of the sandbox.",
        );
        if (!ok) return;
        void (async () => {
          try {
            await signOut();
          } catch {
            /* still leave */
          }
          window.location.href = "/auth";
        })();
      });
    }

    if (avatarWrap && fileInput && avatarWrap.dataset.wired !== "1") {
      avatarWrap.dataset.wired = "1";
      avatarWrap.addEventListener("click", () => fileInput.click());
      fileInput.addEventListener("change", () => {
        const file = fileInput.files?.[0];
        if (!file || !avatarImg) return;
        const url = URL.createObjectURL(file);
        avatarImg.src = url;
        profileHtml = captureProfileHtml(panel);
        syncSubmit();
      });
    }

    syncSubmit();
  };

  const syncSettingsUrl = (label: string) => {
    const next =
      label === "Members"
        ? "/settings?tab=team"
        : label === "Organization"
          ? "/settings?tab=organization"
          : "/settings";
    const current = `${window.location.pathname}${window.location.search}`;
    if (current === next) return;
    window.history.replaceState(window.history.state, "", next);
    wireWorkspaceSettingsNav(settingsRoot);
  };

  tablist.querySelectorAll<HTMLButtonElement>('[role="tab"]').forEach((tab) => {
    if (tab.dataset.wired === "1") return;
    tab.dataset.wired = "1";
    tab.addEventListener("click", (event) => {
      event.preventDefault();
      const label = (tab.textContent || "").trim();
      if (!label || label === activeTab) return;
      showPanel(label);
      syncSettingsUrl(label);
    });
  });

  const initialTab = new URLSearchParams(window.location.search).get("tab");
  if (initialTab === "team") {
    showPanel("Members");
  } else if (initialTab === "organization") {
    showPanel("Organization");
  } else {
    wireProfileForm(profilePanel);
    setTabState("Profile");
  }
}

function wireOverlayTriggers(
  root: HTMLElement,
  openOverlay: (kind: Exclude<SandboxOverlay, null>) => void,
) {
  const bind = (selector: string, kind: Exclude<SandboxOverlay, null>) => {
    root.querySelectorAll<HTMLButtonElement>(selector).forEach((btn) => {
      if (btn.dataset.overlayWired === kind) return;
      btn.dataset.overlayWired = kind;
      btn.addEventListener("click", (event) => {
        event.preventDefault();
        event.stopPropagation();
        openOverlay(kind);
      });
    });
  };

  bind('[aria-label="Find a page or tool"], .workspace-drawer-search', "search");
  bind('[aria-label="Notifications"]', "notifications");
  bind('[aria-label="Workspace assistant"], [aria-label="AI Agents"]', "assistant");
  bind('[aria-label="Language"]', "language");
  bind('[aria-label="Switch workspace"]', "workspace");
  bind('[aria-label="Open navigation"]', "navigation");

  root.querySelectorAll<HTMLButtonElement>("button.workspace-secondary").forEach((btn) => {
    if (!isAccountButton(btn)) return;
    if (btn.dataset.overlayWired === "account") return;
    btn.dataset.overlayWired = "account";
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openOverlay("account");
    });
  });

  root.querySelectorAll<HTMLButtonElement>("button").forEach((btn) => {
    const text = btn.textContent?.replace(/\s+/g, " ").trim() || "";
    if (!text.startsWith("AI") || !text.includes("Assistant")) return;
    if (btn.dataset.overlayWired === "assistant") return;
    btn.dataset.overlayWired = "assistant";
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openOverlay("assistant");
    });
  });

  root.querySelectorAll<HTMLButtonElement>("button").forEach((btn) => {
    const text = btn.textContent?.replace(/\s+/g, " ").trim() || "";
    if (!text.includes("Open") || !text.includes("Inbox")) return;
    if (btn.dataset.overlayWired === "inbox") return;
    btn.dataset.overlayWired = "inbox";
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      event.stopPropagation();
      window.location.assign("/inbox");
    });
  });
}

function readRailHtml(root: HTMLElement) {
  const rail = root.querySelector(".md-rail");
  return rail?.innerHTML ?? "";
}

type Props = {
  html: string;
};

export function TruHuddleSandboxClient({ html }: Props) {
  const hostRef = useRef<HTMLDivElement>(null);
  const router = useRouter();
  const { muted, toggleMuted, unread } = useInbox();
  const [overlay, setOverlay] = useState<SandboxOverlay>(null);
  const [railHtml, setRailHtml] = useState("");
  const [contacts, setContacts] = useState<SandboxContact[]>([]);
  const [contactDeleteTarget, setContactDeleteTarget] = useState<SandboxContact | null>(null);
  const [widgetPreview, setWidgetPreview] = useState<WidgetPreviewAppearance>(DEFAULT_WIDGET_PREVIEW);
  const dumpHtml = useMemo(() => wrapDumpViewport(html), [html]);

  const openOverlay = useCallback((kind: Exclude<SandboxOverlay, null>) => {
    if (kind === "navigation" && hostRef.current) {
      setRailHtml(readRailHtml(hostRef.current));
    }
    setOverlay(kind);
  }, []);
  const closeOverlay = useCallback(() => {
    setOverlay(null);
    setContactDeleteTarget(null);
    const host = hostRef.current;
    host
      ?.querySelectorAll<HTMLElement>(".md-contacts-panel .md-lined-list > [data-delete-pending='1']")
      .forEach((row) => {
        delete row.dataset.deletePending;
      });
  }, []);
  const openNestedOverlay = useCallback((kind: Exclude<SandboxOverlay, null | "navigation">) => {
    setOverlay(kind);
  }, []);

  const handleContactSelect = useCallback((email: string) => {
    const host = hostRef.current;
    if (!host) return;
    const panel = host.querySelector(".md-contacts-panel");
    if (!panel) return;
    panel.querySelectorAll<HTMLElement>(".md-lined-list > [data-active]").forEach((row) => {
      const rowEmail =
        row.querySelector<HTMLElement>(".text-text-500")?.getAttribute("title") ||
        row.querySelector(".text-text-500")?.textContent?.trim() ||
        "";
      const active = rowEmail.toLowerCase() === email.toLowerCase();
      row.setAttribute("data-active", active ? "true" : "false");
      row.classList.toggle("bg-subtle", active);
      if (active) row.scrollIntoView({ block: "nearest", behavior: "smooth" });
    });
  }, []);

  const handleContactAdd = useCallback((contact: { name: string; email: string; avatar?: string }) => {
    const host = hostRef.current;
    if (!host) return;
    const list = host.querySelector<HTMLElement>(".md-contacts-panel .md-lined-list");
    if (!list) return;
    const avatar =
      contact.avatar ||
      `/api/avatar?name=${encodeURIComponent(contact.name)}&background=E5E5E5&color=171717`;
    const wrap = document.createElement("div");
    wrap.innerHTML = contactRowHtml({ name: contact.name, email: contact.email, avatar });
    const row = wrap.firstElementChild as HTMLElement | null;
    if (!row) return;
    list.prepend(row);
    updateContactsPagination(host);
    const rewire = (host as HTMLElement & { __wireContactRows?: () => void }).__wireContactRows;
    const sync = (host as HTMLElement & { __syncContacts?: () => void }).__syncContacts;
    rewire?.();
    sync?.();
    handleContactSelect(contact.email);
  }, [handleContactSelect]);

  const handleContactDeleteConfirm = useCallback(() => {
    const host = hostRef.current;
    if (!host) return;
    const pending = host.querySelector<HTMLElement>(
      ".md-contacts-panel .md-lined-list > [data-delete-pending='1']",
    );
    pending?.remove();
    updateContactsPagination(host);
    const sync = (host as HTMLElement & { __syncContacts?: () => void }).__syncContacts;
    sync?.();
    setContactDeleteTarget(null);
  }, []);

  useEffect(() => {
    ensureStyles();
    const doc = document.documentElement;
    const body = document.body;
    const prev = {
      design: doc.getAttribute("data-design-system"),
      darkEnabled: doc.getAttribute("data-platform-dark-enabled"),
      colorMode: doc.getAttribute("data-color-mode"),
      workspaceDesign: doc.getAttribute("data-workspace-design"),
      className: doc.className,
      bodyClassName: body.className,
    };
    doc.dataset.designSystem = "truhuddle";
    doc.dataset.platformDarkEnabled = "true";
    doc.dataset.workspaceDesign = "compact";
    doc.classList.add("h-full", "bg-canvas", "font-sans");
    body.classList.add(
      "h-full",
      "bg-canvas",
      "text-foreground",
      "selection:bg-stone-800",
      "selection:text-stone-50",
    );
    applyTheme(readTheme());

    const host = hostRef.current;
    if (!host) return;

    // Mirror TruHuddle shell JS: pin the dump viewport.
    host.querySelectorAll<HTMLElement>("[data-page-scroll]").forEach((el) => {
      el.setAttribute("data-app-viewport", "fixed");
      el.scrollTop = 0;
    });

    wireTheme(host);
    wireRailCollapse(host);
    wireLogout(host);
    wireMute(host, muted, toggleMuted);
    wireOverlayTriggers(host, openOverlay);
    wireInboxConversations(host);
    wireContacts(host, openOverlay, setContacts, setContactDeleteTarget);
    wireSettings(host);
    wireWidgetSettings(host, openOverlay, setWidgetPreview);
    wireIntegrations(host);
    wireDeveloper(host);
    wireAgents(host);
    wireCallSystem(host);
    wireCloud(host, openOverlay);
    wireBilling(host, openOverlay);
    wireSupport(host);
    setRailHtml(readRailHtml(host));

    host.querySelectorAll('[aria-label="Notifications"]').forEach((btn) => {
      const dot = btn.querySelector(".bg-brand-primary, .absolute.top-2.right-2");
      if (!(dot instanceof HTMLElement)) return;
      dot.style.display = unread > 0 ? "" : "none";
    });

    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest?.("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      const href = anchor.getAttribute("href");
      if (!href || href.startsWith("http") || href.startsWith("mailto:") || href.startsWith("#")) return;
      event.preventDefault();
      router.push(href);
    };
    host.addEventListener("click", onClick);

    return () => {
      host.removeEventListener("click", onClick);
      if (prev.design == null) doc.removeAttribute("data-design-system");
      else doc.setAttribute("data-design-system", prev.design);
      if (prev.darkEnabled == null) doc.removeAttribute("data-platform-dark-enabled");
      else doc.setAttribute("data-platform-dark-enabled", prev.darkEnabled);
      if (prev.colorMode == null) doc.removeAttribute("data-color-mode");
      else doc.setAttribute("data-color-mode", prev.colorMode);
      if (prev.workspaceDesign == null) doc.removeAttribute("data-workspace-design");
      else doc.setAttribute("data-workspace-design", prev.workspaceDesign);
      doc.className = prev.className;
      body.className = prev.bodyClassName;
    };
  }, [dumpHtml, router, muted, toggleMuted, unread, openOverlay]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;
    host.querySelectorAll<HTMLButtonElement>('[aria-label="Open navigation"]').forEach((btn) => {
      btn.setAttribute("aria-expanded", overlay === "navigation" ? "true" : "false");
    });
  }, [overlay]);

  return (
    <>
      <div
        ref={hostRef}
        id="truhuddle-sandbox-root"
        className="h-full min-h-0 overflow-hidden bg-canvas"
        dangerouslySetInnerHTML={{ __html: dumpHtml }}
      />
      <TruHuddleSandboxOverlays
        open={overlay}
        onClose={closeOverlay}
        railHtml={railHtml}
        onOpenOverlay={openNestedOverlay}
        contacts={contacts}
        contactDeleteTarget={contactDeleteTarget}
        onContactSelect={handleContactSelect}
        onContactAdd={handleContactAdd}
        onContactDeleteConfirm={handleContactDeleteConfirm}
        widgetPreview={widgetPreview}
      />
    </>
  );
}
