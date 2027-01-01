"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { signOut } from "@/lib/auth-client";
import { useInbox } from "@/components/support/inbox-context";
import {
  TruHuddleSandboxOverlays,
  type SandboxOverlay,
} from "./sandbox-overlays";

const THEME_KEY = "truhuddle-platform-theme";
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

  if (!document.getElementById("truhuddle-rail-fix")) {
    const style = document.createElement("style");
    style.id = "truhuddle-rail-fix";
    style.textContent = `
html[data-design-system="truhuddle"] #truhuddle-sandbox-root,
html[data-design-system="truhuddle"] #truhuddle-sandbox-root > .h-full,
html[data-design-system="truhuddle"] #truhuddle-sandbox-root [data-page-scroll],
html[data-design-system="truhuddle"] #truhuddle-sandbox-root .md-application,
html[data-design-system="truhuddle"] #truhuddle-sandbox-root .md-app-shell {
  height: 100%;
  min-height: 0;
}
html[data-design-system="truhuddle"] #truhuddle-sandbox-root [data-page-scroll][data-app-viewport="fixed"] {
  overflow: hidden !important;
}
@media (min-width: 768px) {
  html[data-design-system="truhuddle"] aside.md-rail {
    display: flex !important;
    visibility: visible !important;
    opacity: 1 !important;
    position: fixed !important;
    inset-block: var(--md-notice-height, 0) 0 !important;
    inset-inline-start: 0 !important;
    width: var(--md-layout-rail-current, var(--md-layout-drawer, 224px)) !important;
    z-index: 45 !important;
    background: var(--ui-canvas) !important;
    flex-direction: column !important;
  }
  html[data-design-system="truhuddle"] .md-app-shell {
    padding-inline-start: var(--md-layout-rail-current, var(--md-layout-drawer, 224px)) !important;
  }
}
@media (max-width: 767px) {
  html[data-design-system="truhuddle"] .workspace-mobile-bar {
    display: flex !important;
  }
}
`;
    document.head.appendChild(style);
  }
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

function wireRailCollapse(root: HTMLElement) {
  const shell = root.querySelector<HTMLElement>(".md-app-shell");
  const btn = root.querySelector<HTMLButtonElement>(
    '[aria-label="Collapse navigation"], [aria-label="Expand navigation"]',
  );
  if (!shell || !btn || btn.dataset.wired === "1") return;
  btn.dataset.wired = "1";
  btn.addEventListener("click", () => {
    const expanded = shell.getAttribute("data-rail-expanded") !== "false";
    shell.setAttribute("data-rail-expanded", expanded ? "false" : "true");
    btn.setAttribute("aria-expanded", expanded ? "false" : "true");
    btn.setAttribute("aria-label", expanded ? "Expand navigation" : "Collapse navigation");
    btn.setAttribute("title", expanded ? "Expand navigation" : "Collapse navigation");
    const label = btn.querySelector("span:last-child");
    if (label) label.textContent = expanded ? "Expand sidebar" : "Collapse sidebar";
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
  const dumpHtml = useMemo(() => wrapDumpViewport(html), [html]);

  const openOverlay = useCallback((kind: Exclude<SandboxOverlay, null>) => {
    if (kind === "navigation" && hostRef.current) {
      setRailHtml(readRailHtml(hostRef.current));
    }
    setOverlay(kind);
  }, []);
  const closeOverlay = useCallback(() => setOverlay(null), []);
  const openNestedOverlay = useCallback((kind: Exclude<SandboxOverlay, null | "navigation">) => {
    setOverlay(kind);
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
      />
    </>
  );
}
