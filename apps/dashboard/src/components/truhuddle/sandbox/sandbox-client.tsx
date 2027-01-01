"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "@/lib/auth-client";
import { useInbox } from "@/components/support/inbox-context";
import {
  TruHuddleSandboxOverlays,
  type SandboxContact,
  type SandboxOverlay,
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

function wireInboxConversations(root: HTMLElement) {
  const grid = root.querySelector<HTMLElement>(".md-inbox-grid");
  const thread = root.querySelector<HTMLElement>(".md-inbox-thread");
  const rows = root.querySelectorAll<HTMLButtonElement>(".md-inbox-rows button[type='button']");
  if (!grid || !thread || rows.length === 0) return;

  const emptyHtml = thread.innerHTML;

  rows.forEach((btn) => {
    if (btn.dataset.wired === "inbox-row") return;
    btn.dataset.wired = "inbox-row";
    btn.addEventListener("click", () => {
      rows.forEach((row) => row.setAttribute("data-active", "false"));
      btn.setAttribute("data-active", "true");
      grid.setAttribute("data-thread-open", "true");

      const name =
        btn.querySelector(".text-foreground")?.textContent?.trim() || "Conversation";
      const preview =
        btn.querySelector(".text-text-500")?.textContent?.trim() || "No messages yet.";
      const avatar =
        btn.querySelector<HTMLImageElement>("img.workspace-avatar, img.rounded-full")?.src ||
        `/api/avatar?name=${encodeURIComponent(name)}`;
      const badge =
        btn.querySelector(".bg-warning-soft, .bg-primary-container, .bg-secondary-container, .bg-tertiary-container")
          ?.textContent?.trim() || "";

      thread.innerHTML = `
<div class="flex h-full min-h-0 flex-col">
  <div class="flex items-center gap-3 border-b border-line-soft pb-3">
    <button type="button" aria-label="Back to conversations" class="md-icon-button md-state md:hidden shrink-0">
      <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" color="currentColor"><path d="M15 6C15 6 9.00001 10.4189 9 12C8.99999 13.5812 15 18 15 18" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" stroke-width="1.5"></path></svg>
    </button>
    <img class="size-9 rounded-full object-cover workspace-avatar bg-subtle shrink-0" alt="" src="${escapeHtml(avatar)}">
    <div class="min-w-0 flex-1">
      <p class="truncate text-base text-foreground">${escapeHtml(name)}</p>
      <p class="truncate text-sm text-text-500">${badge ? escapeHtml(badge) : "Open conversation"}</p>
    </div>
  </div>
  <div class="md-scroll-region flex-1 min-h-0 py-4 space-y-3">
    <div class="flex justify-start">
      <div class="max-w-[85%] rounded-2xl bg-subtle px-3.5 py-2.5 text-sm text-foreground">${escapeHtml(preview)}</div>
    </div>
  </div>
  <div class="border-t border-line-soft pt-3">
    <div class="flex items-end gap-2 rounded-2xl bg-subtle px-3 py-2">
      <textarea rows="1" placeholder="Write a reply" class="min-h-10 max-h-32 w-full resize-none bg-transparent text-sm text-foreground outline-none placeholder:text-text-400"></textarea>
      <button type="button" class="md-button shrink-0" data-variant="primary"><span class="relative z-10">Send</span></button>
    </div>
  </div>
</div>`;

      const back = thread.querySelector<HTMLButtonElement>('[aria-label="Back to conversations"]');
      back?.addEventListener("click", () => {
        grid.setAttribute("data-thread-open", "false");
        rows.forEach((row) => row.setAttribute("data-active", "false"));
        thread.innerHTML = emptyHtml;
      });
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
  settingsRoot.querySelectorAll<HTMLAnchorElement>("a.workspace-setting-link").forEach((link) => {
    const href = link.getAttribute("href") || "";
    const current =
      href === "/settings"
        ? path === "/settings" || path === "/settings?"
        : path === href || path.startsWith(`${href}&`) || path.startsWith(`${href}?`);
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

function wireWidgetSettings(root: HTMLElement) {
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
      sw.addEventListener("click", (event) => {
        event.preventDefault();
        const on = sw.getAttribute("aria-checked") === "true";
        sw.setAttribute("aria-checked", on ? "false" : "true");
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
          flashControl(el, "Preview opens here");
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
          flashControl(btn, "Preview opens here");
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
    btn.addEventListener("click", (event) => {
      event.preventDefault();
      flashControl(btn, "Preview opens here");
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

function wireCloud(root: HTMLElement) {
  const page = root.querySelector<HTMLElement>(".md-page.md-scroll-page");
  const title = page?.querySelector("h1")?.textContent || "";
  if (!page || !title.includes("Cloud files")) return;

  page.querySelectorAll<HTMLElement>("button").forEach((btn) => {
    if (btn.dataset.wired === "1") return;
    const label = (btn.textContent || "").replace(/\s+/g, " ").trim();
    if (!label) return;
    btn.dataset.wired = "1";
    btn.addEventListener("click", (event) => {
      if (btn.disabled) return;
      event.preventDefault();
      event.stopPropagation();
      if (label === "Clear unused files") {
        flashControl(btn, "Unused files cleared");
        return;
      }
      if (label === "All" || label === "Images" || label === "Audio") {
        page.querySelectorAll<HTMLButtonElement>("button").forEach((peer) => {
          const peerLabel = (peer.textContent || "").replace(/\s+/g, " ").trim();
          if (peerLabel === "All" || peerLabel === "Images" || peerLabel === "Audio") {
            peer.setAttribute("aria-pressed", peer === btn ? "true" : "false");
            peer.classList.toggle("bg-subtle", peer === btn);
          }
        });
        return;
      }
      flashControl(btn, "Folder opens here");
    });
  });
}

function wireBilling(root: HTMLElement) {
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
      const messages: Record<string, string> = {
        topup: "Checkout opens here",
        invoices: "Invoices open here",
        payment: "Payment opens here",
        plan: "Plans open here",
      };
      flashControl(el, messages[action] || "Opens here");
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

  wireProfileForm(profilePanel);
  setTabState("Profile");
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
    wireWidgetSettings(host);
    wireIntegrations(host);
    wireDeveloper(host);
    wireAgents(host);
    wireCallSystem(host);
    wireCloud(host);
    wireBilling(host);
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
      />
    </>
  );
}
