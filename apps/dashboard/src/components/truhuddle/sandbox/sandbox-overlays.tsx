"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useInbox } from "@/components/support/inbox-context";
import { useAuth } from "@/context/AuthContext";
import { useI18n } from "@/components/i18n-provider";
import { isRtl, locales, type Locale } from "@/i18n";
import { signOut } from "@/lib/auth-client";

const SEARCH_ITEMS = [
  { id: "overview", href: "/", label: "Overview", hint: "Support dashboard" },
  { id: "inbox", href: "/inbox", label: "Inbox", hint: "Customer conversations" },
  { id: "contacts", href: "/contacts", label: "Contacts", hint: "People you support" },
  { id: "workspace", href: "/workspace", label: "Workspace", hint: "Team and settings" },
  { id: "widget", href: "/widget", label: "Widget settings", hint: "Appearance and features" },
  { id: "members", href: "/settings?tab=team", label: "Team", hint: "Who can answer customers" },
  { id: "settings", href: "/settings", label: "Settings", hint: "Account preferences" },
  { id: "integrations", href: "/integrations", label: "Integrations", hint: "Connected apps" },
  { id: "developer", href: "/developer", label: "Developer", hint: "API keys and webhooks" },
  { id: "agents", href: "/agents", label: "AI agents", hint: "Guidelines and assistants" },
  { id: "call-system", href: "/call-system", label: "Call system", hint: "Voice and keypad" },
  { id: "cloud", href: "/cloud", label: "Cloud files", hint: "Photos and storage" },
  { id: "billing", href: "/billing", label: "Billing & credits", hint: "Wallet and usage rates" },
  { id: "support", href: "/support", label: "Request features", hint: "Share product ideas" },
] as const;

const NATIVE: Record<Locale, string> = {
  en: "English",
  ar: "العربية",
  es: "Español",
  fr: "Français",
  de: "Deutsch",
  pt: "Português",
  ja: "日本語",
  zh: "中文",
  tr: "Türkçe",
  ru: "Русский",
};

function SearchIcon({ size = 21 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" color="currentColor" aria-hidden="true">
      <path opacity="0.4" d="M2 11.0003C2 6.0297 6.02944 2.00026 11 2.00026C15.9706 2.00026 20 6.0297 20 11.0003C20 15.9708 15.9706 20.0003 11 20.0003C6.02944 20.0003 2 15.9708 2 11.0003ZM11 4.00026C7.13401 4.00026 4 7.13427 4 11.0003C4 14.8663 7.13401 18.0003 11 18.0003C14.866 18.0003 18 14.8663 18 11.0003C18 7.13427 14.866 4.00026 11 4.00026Z" fill="currentColor" fillRule="evenodd" clipRule="evenodd" />
      <path d="M18.0319 16.6174C17.6143 17.1395 17.1397 17.614 16.6177 18.0317L20.2929 21.7069C20.6834 22.0974 21.3166 22.0974 21.7071 21.7069C22.0976 21.3163 22.0976 20.6832 21.7071 20.2926L18.0319 16.6174Z" fill="currentColor" />
    </svg>
  );
}

function CloseIcon({ size = 22 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" color="currentColor" aria-hidden="true">
      <path d="M18 6L6 18M6 6L18 18" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ChevronIcon() {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" color="currentColor" className="shrink-0 text-text-400" aria-hidden="true">
      <path d="M9.00005 6C9.00005 6 15 10.4189 15 12C15 13.5812 9 18 9 18" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
    </svg>
  );
}

function AssistantLogo({ className = "size-20" }: { className?: string }) {
  return (
    <svg viewBox="128 176 760 704" aria-hidden="true" className={`truhuddle-assistant-logo ${className}`} data-state="idle">
      <g className="assistant-head" fill="currentColor">
        <path d="M512 198C357 198 171 398 163 548C149 752 254 858 512 858C765 858 850 756 858 567C865 406 670 198 512 198Z" />
        <g className="assistant-gaze assistant-eye-fill" fill="var(--ui-surface,#fff)">
          <path className="assistant-eye assistant-eye-left" d="M457 560C407 559 376 596 376 638L374 687C373 737 412 776 462 776C513 777 537 742 542 691L547 654C551 605 506 561 457 560Z" />
          <path className="assistant-eye assistant-eye-right" d="M679 568C629 569 595 606 584 650C573 698 597 744 633 755C679 771 722 736 739 694C760 641 750 569 679 568Z" />
        </g>
      </g>
    </svg>
  );
}

export type SandboxOverlay =
  | "search"
  | "notifications"
  | "assistant"
  | "language"
  | "account"
  | "workspace"
  | "navigation"
  | "contact-search"
  | "contact-add"
  | "contact-delete"
  | "widget-preview"
  | "cloud-clear"
  | "billing-fund"
  | "billing-usage"
  | "billing-plan"
  | null;

export type SandboxContact = {
  name: string;
  email: string;
  avatar: string;
};

export type WidgetPreviewAppearance = {
  greeting: string;
  headline: string;
  starters: string[];
  placement: "left" | "right";
  branding: boolean;
  supportName: string;
};

export const DEFAULT_WIDGET_PREVIEW: WidgetPreviewAppearance = {
  greeting: "Hi there 👋",
  headline: "How can we help you today?",
  starters: ["How do I get started?", "How can I update my account?", "Where can I find help?"],
  placement: "right",
  branding: true,
  supportName: "Northstar Studio",
};

type Props = {
  open: SandboxOverlay;
  onClose: () => void;
  railHtml?: string;
  onOpenOverlay?: (kind: Exclude<SandboxOverlay, null | "navigation">) => void;
  contacts?: SandboxContact[];
  contactDeleteTarget?: SandboxContact | null;
  onContactSelect?: (email: string) => void;
  onContactAdd?: (contact: { name: string; email: string; avatar?: string }) => void;
  onContactDeleteConfirm?: () => void;
  widgetPreview?: WidgetPreviewAppearance | null;
};

export function TruHuddleSandboxOverlays({
  open,
  onClose,
  railHtml = "",
  onOpenOverlay,
  contacts = [],
  contactDeleteTarget = null,
  onContactSelect,
  onContactAdd,
  onContactDeleteConfirm,
  widgetPreview = null,
}: Props) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !open) return null;

  const node =
    open === "search" ? (
      <SearchOverlay onClose={onClose} />
    ) : open === "notifications" ? (
      <NotificationsOverlay onClose={onClose} />
    ) : open === "assistant" ? (
      <AssistantOverlay onClose={onClose} />
    ) : open === "language" ? (
      <LanguageOverlay onClose={onClose} />
    ) : open === "account" ? (
      <AccountOverlay onClose={onClose} />
    ) : open === "workspace" ? (
      <WorkspaceOverlay onClose={onClose} />
    ) : open === "contact-search" ? (
      <ContactSearchOverlay
        contacts={contacts}
        onClose={onClose}
        onSelect={(email) => {
          onContactSelect?.(email);
          onClose();
        }}
      />
    ) : open === "contact-add" ? (
      <ContactAddOverlay
        onClose={onClose}
        onAdd={(contact) => {
          onContactAdd?.(contact);
          onClose();
        }}
      />
    ) : open === "contact-delete" ? (
      <ContactDeleteOverlay
        target={contactDeleteTarget}
        onClose={onClose}
        onConfirm={() => {
          onContactDeleteConfirm?.();
          onClose();
        }}
      />
    ) : open === "widget-preview" ? (
      <WidgetPreviewOverlay appearance={widgetPreview || DEFAULT_WIDGET_PREVIEW} onClose={onClose} />
    ) : open === "cloud-clear" ? (
      <CloudClearOverlay onClose={onClose} />
    ) : open === "billing-fund" ? (
      <BillingFundOverlay onClose={onClose} />
    ) : open === "billing-usage" ? (
      <BillingUsageOverlay onClose={onClose} />
    ) : open === "billing-plan" ? (
      <BillingPlanOverlay onClose={onClose} />
    ) : (
      <NavigationDrawer
        railHtml={railHtml}
        onClose={onClose}
        onOpenOverlay={onOpenOverlay}
      />
    );

  return createPortal(node, document.body);
}

function useEscape(onClose: () => void) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        onClose();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
}

function PopupShell({
  title,
  onClose,
  children,
  maxWidth = "max-w-sm",
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
  maxWidth?: string;
}) {
  const titleId = useId();
  useEscape(onClose);
  return (
    <div className="pointer-events-auto fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`md-popup md-dialog-panel relative flex max-h-[80vh] w-full ${maxWidth} flex-col overflow-hidden bg-surface-container-high text-foreground`}
        style={{
          borderRadius: "var(--workspace-panel, var(--md-shape-dialog, 28px))",
          fontFamily: "var(--theme-body, var(--font-league-spartan))",
        }}
      >
        <div className="flex shrink-0 items-center justify-between p-5">
          <h3 id={titleId} className="text-lg tracking-tight text-foreground">
            {title}
          </h3>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="text-text-400 outline-none transition-colors hover:text-foreground"
          >
            <CloseIcon size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

function SearchOverlay({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const label = "Find a page or tool";
  useEscape(onClose);
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [...SEARCH_ITEMS];
    return SEARCH_ITEMS.filter(
      (item) => item.label.toLowerCase().includes(q) || item.hint.toLowerCase().includes(q),
    );
  }, [query]);

  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  return (
    <div className="md-search-overlay fixed inset-0 z-[150] flex">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close search"
        onClick={onClose}
        className="absolute inset-0 bg-black/35 max-md:hidden"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="md-search-panel relative flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-surface-container-high text-foreground"
        style={{ fontFamily: "var(--theme-body, var(--font-league-spartan))" }}
      >
        <div className="flex shrink-0 items-center gap-3 p-4 sm:p-5">
          <div className="md-command-input focus-within:ring-line flex min-w-0 flex-1 items-center gap-3 focus-within:ring-1">
            <SearchIcon />
            <input
              ref={inputRef}
              dir="auto"
              type="search"
              aria-label={label}
              value={query}
              maxLength={100}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && found[0]) {
                  event.preventDefault();
                  go(found[0].href);
                }
              }}
              placeholder={label}
              className="min-w-0 flex-1 bg-transparent outline-none"
            />
          </div>
          <button type="button" aria-label="Close search" onClick={onClose} className="md-icon-button md-state">
            <CloseIcon />
          </button>
        </div>
        <div className="md-search-results md-lined-list min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-3">
          {found.map((item) => (
            <button
              key={item.id}
              type="button"
              className="flex w-full min-w-0 items-center gap-4 rounded-xl px-5 py-3 text-left hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary sm:px-7 sm:py-4"
              onClick={() => go(item.href)}
            >
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base text-foreground">{item.label}</span>
                <span className="mt-1 block truncate text-sm text-text-500">{item.hint}</span>
              </span>
              <ChevronIcon />
            </button>
          ))}
          {found.length === 0 && (
            <p className="py-10 text-center text-sm text-text-400">No matching results.</p>
          )}
        </div>
      </div>
    </div>
  );
}

function NotificationsOverlay({ onClose }: { onClose: () => void }) {
  const { conversations, unread, markRead } = useInbox();

  const notes = conversations
    .filter((c) => c.unread > 0)
    .map((c) => ({
      id: c.id,
      title: c.name,
      message: c.messages.at(-1)?.text || "New message",
      href: "/inbox",
    }));

  return (
    <PopupShell title="Notifications" onClose={onClose}>
      <div className="flex min-h-80 flex-col px-3 pb-5">
        {notes.length > 0 ? (
          <div className="md-lined-list min-h-0 flex-1 overflow-y-auto">
            {notes.map((note) => (
              <button
                key={note.id}
                type="button"
                className="flex w-full items-start gap-3 rounded-xl px-2 py-4 text-left hover:bg-subtle"
                onClick={() => {
                  markRead(note.id);
                  onClose();
                  window.location.assign(note.href);
                }}
              >
                <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand-primary" />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-base text-foreground">{note.title}</span>
                  <span className="mt-1 block truncate text-sm text-text-500">{note.message}</span>
                </span>
              </button>
            ))}
          </div>
        ) : (
          <p className="py-12 text-center text-sm text-text-500">You have no notifications.</p>
        )}
        <div className="mt-4 flex items-center justify-between gap-3 px-2 text-sm text-text-500">
          <span>
            Page 1 of 1{unread > 0 ? ` · ${unread} unread` : ""}
          </span>
        </div>
      </div>
    </PopupShell>
  );
}

function AssistantOverlay({ onClose }: { onClose: () => void }) {
  const [prompt, setPrompt] = useState("");

  return (
    <PopupShell title="Workspace assistant" onClose={onClose} maxWidth="max-w-md">
      <div className="flex flex-col items-center gap-5 px-5 pb-6 text-center">
        <div className="text-text-300 opacity-70">
          <AssistantLogo />
        </div>
        <p className="max-w-sm text-base text-text-500">
          Ask for a summary of open conversations, draft a reply, or jump to inbox work.
        </p>
        <form
          className="md-command-input focus-within:ring-line flex w-full items-center gap-3 focus-within:ring-1"
          onSubmit={(event) => {
            event.preventDefault();
            onClose();
            window.location.assign("/inbox");
          }}
        >
          <input
            autoFocus
            value={prompt}
            onChange={(event) => setPrompt(event.target.value)}
            placeholder="Ask the workspace assistant"
            className="min-w-0 flex-1 bg-transparent px-1 py-2 outline-none"
            aria-label="Ask the workspace assistant"
          />
          <button type="submit" className="md-button" data-variant="primary">
            <span className="relative z-10">Open inbox</span>
          </button>
        </form>
      </div>
    </PopupShell>
  );
}

function LanguageOverlay({ onClose }: { onClose: () => void }) {
  const { locale, setLocale } = useI18n();

  return (
    <PopupShell title="Language" onClose={onClose}>
      <div className="md-lined-list min-h-0 space-y-1 overflow-y-auto px-3 pb-5">
        {locales.map((code) => {
          const active = code === locale;
          return (
            <button
              key={code}
              type="button"
              lang={code}
              dir={isRtl(code) ? "rtl" : "ltr"}
              aria-pressed={active}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-subtle ${
                active ? "bg-subtle" : ""
              }`}
              onClick={() => {
                setLocale(code);
                onClose();
              }}
            >
              <span className="min-w-0 flex-1 truncate text-base text-foreground">
                {NATIVE[code] ?? code}
              </span>
              {active ? (
                <span className="text-sm text-text-500">Current</span>
              ) : (
                <ChevronIcon />
              )}
            </button>
          );
        })}
      </div>
    </PopupShell>
  );
}

function AccountOverlay({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const { user } = useAuth();
  const name = user?.name || "Your account";
  const email = user?.email || "";
  const avatar =
    user?.image ||
    `/api/avatar?name=${encodeURIComponent(name)}&background=000000&color=FFFFFF`;

  const go = (href: string) => {
    onClose();
    router.push(href);
  };

  return (
    <PopupShell title="Your account" onClose={onClose}>
      <div className="flex flex-col gap-4 px-5 pb-5">
        <div className="flex items-center gap-3 rounded-2xl bg-subtle px-3 py-3">
          <img alt="" src={avatar} className="size-11 rounded-xl object-cover" />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base text-foreground">{name}</p>
            {email ? <p className="mt-0.5 truncate text-sm text-text-500">{email}</p> : null}
          </div>
        </div>
        <div className="md-lined-list space-y-1">
          <button
            type="button"
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-subtle"
            onClick={() => go("/settings")}
          >
            <span className="min-w-0 flex-1 text-base text-foreground">Settings</span>
            <ChevronIcon />
          </button>
          <button
            type="button"
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-subtle"
            onClick={() => go("/billing")}
          >
            <span className="min-w-0 flex-1 text-base text-foreground">Billing</span>
            <ChevronIcon />
          </button>
          <button
            type="button"
            className="flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-subtle"
            onClick={() => {
              onClose();
              void (async () => {
                try {
                  await signOut();
                } catch {
                  /* still leave */
                }
                window.location.href = "/auth";
              })();
            }}
          >
            <span className="min-w-0 flex-1 text-base text-foreground">Log out</span>
            <ChevronIcon />
          </button>
        </div>
      </div>
    </PopupShell>
  );
}

function WorkspaceOverlay({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const workspaces = [
    {
      id: "northstar",
      name: "Northstar Studio",
      role: "owner",
      href: "/workspace",
      avatar: "/assets/sandbox/workspace-logo.svg",
    },
  ];

  return (
    <PopupShell title="Workspaces" onClose={onClose} maxWidth="max-w-md">
      <div className="md-workspace-picker px-3 pb-5">
        <div className="md-workspace-list">
          {workspaces.map((ws) => (
            <button
              key={ws.id}
              type="button"
              className="md-settings-row md-state"
              aria-current="true"
              onClick={() => {
                onClose();
                router.push(ws.href);
              }}
            >
              <span className="md-tool-icon overflow-hidden p-0">
                <img alt="" src={ws.avatar} className="size-full object-cover" />
              </span>
              <span className="min-w-0 flex-1 text-left">
                <span className="block truncate text-base text-foreground">{ws.name}</span>
                <span className="mt-0.5 block truncate text-xs capitalize text-text-500">{ws.role}</span>
              </span>
              <span className="shrink-0 text-sm text-text-500">Current</span>
            </button>
          ))}
        </div>
      </div>
    </PopupShell>
  );
}

function ContactSearchOverlay({
  contacts,
  onClose,
  onSelect,
}: {
  contacts: SandboxContact[];
  onClose: () => void;
  onSelect: (email: string) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const label = "Search contacts";
  useEscape(onClose);
  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const found = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return contacts;
    return contacts.filter(
      (contact) =>
        contact.name.toLowerCase().includes(q) || contact.email.toLowerCase().includes(q),
    );
  }, [contacts, query]);

  return (
    <div className="md-search-overlay fixed inset-0 z-[150] flex">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close search"
        onClick={onClose}
        className="absolute inset-0 bg-black/35 max-md:hidden"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="md-search-panel relative flex h-full min-h-0 w-full min-w-0 flex-col overflow-hidden bg-surface-container-high text-foreground"
        style={{ fontFamily: "var(--theme-body, var(--font-league-spartan))" }}
      >
        <div className="flex shrink-0 items-center gap-3 p-4 sm:p-5">
          <div className="md-command-input focus-within:ring-line flex min-w-0 flex-1 items-center gap-3 focus-within:ring-1">
            <SearchIcon />
            <input
              ref={inputRef}
              dir="auto"
              type="search"
              aria-label={label}
              value={query}
              maxLength={100}
              onChange={(event) => setQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter" && found[0]) {
                  event.preventDefault();
                  onSelect(found[0].email);
                }
              }}
              placeholder={label}
              className="min-w-0 flex-1 bg-transparent outline-none"
            />
          </div>
          <button type="button" aria-label="Close search" onClick={onClose} className="md-icon-button md-state">
            <CloseIcon />
          </button>
        </div>
        <div className="md-search-results md-lined-list min-h-0 flex-1 space-y-1 overflow-y-auto overscroll-contain p-3">
          {found.map((contact) => (
            <button
              key={contact.email}
              type="button"
              className="flex w-full min-w-0 items-center gap-3 rounded-xl px-3 py-3 text-left hover:bg-subtle focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-primary"
              onClick={() => onSelect(contact.email)}
            >
              <img
                alt=""
                src={contact.avatar}
                className="size-8 shrink-0 rounded-full object-cover workspace-avatar bg-subtle"
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-base text-foreground">{contact.name}</span>
                <span className="mt-0.5 block truncate text-sm text-text-500">{contact.email}</span>
              </span>
              <ChevronIcon />
            </button>
          ))}
          {found.length === 0 && (
            <p className="py-10 text-center text-sm text-text-400">No matching contacts.</p>
          )}
        </div>
      </div>
    </div>
  );
}

const AVATAR_COLORS = [
  { bg: "D3E3FD", text: "041E49", name: "Blue" },
  { bg: "C2E7FF", text: "001D35", name: "Sky" },
  { bg: "C4EED0", text: "072711", name: "Green" },
  { bg: "FFF0B3", text: "3D2E00", name: "Yellow" },
  { bg: "FFDCC2", text: "2A1700", name: "Peach" },
  { bg: "F9DEDC", text: "410E0B", name: "Rose" },
  { bg: "EADDFF", text: "21005D", name: "Purple" },
] as const;

function hashAvatarColors(seed: string) {
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) {
    hash = Math.imul(hash ^ seed.charCodeAt(i), 0x1000193);
  }
  return AVATAR_COLORS[(hash >>> 0) % AVATAR_COLORS.length];
}

function isHexColor(value: string) {
  return /^#[\da-f]{6}$/i.test(value);
}

function normalizeHexColor(value: string) {
  return `#${value.replace(/[^\da-f]/gi, "").slice(0, 6).toUpperCase()}`;
}

function isValidEmail(value: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

function avatarUrlFor(name: string, background: string, text: string) {
  const bg = background.replace(/^#/, "");
  const color = text.replace(/^#/, "");
  return `/api/avatar?name=${encodeURIComponent(name || "Visitor")}&background=${encodeURIComponent(bg)}&color=${encodeURIComponent(color)}`;
}

function StrokeIcon({
  paths,
  size = 18,
  className,
}: {
  paths: React.ReactNode;
  size?: number;
  className?: string;
}) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      color="currentColor"
      className={className}
      aria-hidden="true"
    >
      {paths}
    </svg>
  );
}

function PlusIcon({ size = 17 }: { size?: number }) {
  return (
    <StrokeIcon size={size} paths={<path d="M12 4V20M20 12H4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />} />
  );
}

function MinusIcon({ size = 17 }: { size?: number }) {
  return (
    <StrokeIcon size={size} paths={<path d="M20 12L4 12" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />} />
  );
}

function BackIcon({ size = 19 }: { size?: number }) {
  return (
    <StrokeIcon size={size} paths={<path d="M15 6C15 6 9.00001 10.4189 9 12C8.99999 13.5812 15 18 15 18" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />} />
  );
}

function PaletteIcon({ size = 16 }: { size?: number }) {
  return (
    <StrokeIcon
      size={size}
      paths={
        <>
          <path
            d="M22 12C22 6.47715 17.5228 2 12 2C6.47715 2 2 6.47715 2 12C2 17.5228 6.47715 22 12 22C12.8417 22 14 22.1163 14 21C14 20.391 13.6832 19.9212 13.3686 19.4544C12.9082 18.7715 12.4523 18.0953 13 17C13.6667 15.6667 14.7778 15.6667 16.4815 15.6667C17.3334 15.6667 18.3334 15.6667 19.5 15.5C21.601 15.1999 22 13.9084 22 12Z"
            stroke="currentColor"
            strokeWidth="1.5"
          />
          <circle cx="9.5" cy="8.5" r="1.5" stroke="currentColor" strokeWidth="1.5" />
          <circle cx="16.5" cy="9.5" r="1.5" stroke="currentColor" strokeWidth="1.5" />
          <path
            d="M7.125 15H7M7.25 15C7.25 15.1381 7.13807 15.25 7 15.25C6.86193 15.25 6.75 15.1381 6.75 15C6.75 14.8619 6.86193 14.75 7 14.75C7.13807 14.75 7.25 14.8619 7.25 15Z"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.5"
          />
        </>
      }
    />
  );
}

function CameraIcon({ size = 14 }: { size?: number }) {
  return (
    <StrokeIcon
      size={size}
      paths={
        <>
          <path
            d="M12.6974 3.5H11.303C10.5884 3.5 10.2311 3.5 9.91067 3.612C9.71499 3.68039 9.53113 3.77879 9.36568 3.90367C9.09474 4.10816 8.89655 4.40544 8.50018 5L8.50017 5.00001C8.29717 5.30453 7.99794 5.75337 7.87867 5.87871C7.58314 6.18927 7.19563 6.39666 6.77329 6.47029C6.60284 6.5 6.41985 6.5 6.05387 6.5C5.07379 6.5 4.58376 6.5 4.18307 6.61342C3.18074 6.89716 2.39734 7.68055 2.1136 8.68289C2.00018 9.08357 2.00018 9.57361 2.00018 10.5537V14.5C2.00018 17.3284 2.00018 18.7426 2.87886 19.6213C3.75754 20.5 5.17176 20.5 8.00018 20.5H16.0002C18.8286 20.5 20.2428 20.5 21.1215 19.6213C22.0002 18.7426 22.0002 17.3284 22.0002 14.5V10.5537C22.0002 9.57361 22.0002 9.08357 21.8868 8.68289C21.603 7.68055 20.8196 6.89716 19.8173 6.61342C19.4166 6.5 18.9266 6.5 17.9465 6.5C17.5805 6.5 17.3975 6.5 17.2271 6.47029C16.8047 6.39666 16.4172 6.18927 16.1217 5.87871C16.0024 5.75336 15.7032 5.30451 15.5002 5C15.1038 4.40544 14.9056 4.10816 14.6347 3.90367C14.4692 3.77879 14.2854 3.68039 14.0897 3.612C13.7693 3.5 13.412 3.5 12.6974 3.5Z"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.5"
          />
          <path
            d="M16.0002 13C16.0002 15.2091 14.2093 17 12.0002 17C9.79104 17 8.00018 15.2091 8.00018 13C8.00018 10.7909 9.79104 9 12.0002 9C14.2093 9 16.0002 10.7909 16.0002 13Z"
            stroke="currentColor"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth="1.5"
          />
          <path
            d="M19.1252 9.5H19.0002M19.2502 9.5C19.2502 9.63807 19.1383 9.75 19.0002 9.75C18.8621 9.75 18.7502 9.63807 18.7502 9.5C18.7502 9.36193 18.8621 9.25 19.0002 9.25C19.1383 9.25 19.2502 9.36193 19.2502 9.5Z"
            stroke="currentColor"
            strokeLinecap="round"
            strokeWidth="1.5"
          />
        </>
      }
    />
  );
}

function CheckCircleIcon({ size = 21 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" color="currentColor" aria-hidden="true">
      <path
        d="M1.25 12C1.25 17.9371 6.06294 22.75 12 22.75C17.9371 22.75 22.75 17.9371 22.75 12C22.75 6.06294 17.9371 1.25 12 1.25C6.06294 1.25 1.25 6.06294 1.25 12ZM16.6757 8.26285C17.0828 8.63604 17.1103 9.26861 16.7372 9.67573L11.2372 15.6757C11.0528 15.8768 10.7944 15.9938 10.5217 15.9998C10.249 16.0057 9.98576 15.9 9.79289 15.7071L7.29289 13.2071C6.90237 12.8166 6.90237 12.1834 7.29289 11.7929C7.68342 11.4024 8.31658 11.4024 8.70711 11.7929L10.4686 13.5544L15.2628 8.32428C15.636 7.91716 16.2686 7.88966 16.6757 8.26285Z"
        fill="currentColor"
        fillRule="evenodd"
        clipRule="evenodd"
      />
    </svg>
  );
}

function ContactField({
  label,
  value,
  onChange,
  type = "text",
  maxLength,
  disabled,
  multiline,
  autoFocus,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  type?: string;
  maxLength?: number;
  disabled?: boolean;
  multiline?: boolean;
  autoFocus?: boolean;
}) {
  const id = useId();
  return (
    <div className="space-y-2 flex-1 w-full">
      <label htmlFor={id} className="text-base text-text-500 block">
        {label}
      </label>
      {multiline ? (
        <textarea
          id={id}
          value={value}
          onChange={(event) => onChange(event.target.value.slice(0, maxLength || 16000))}
          maxLength={maxLength || 16000}
          disabled={disabled}
          rows={4}
          className="w-full px-2 py-3 text-base bg-transparent border-b border-line text-foreground outline-none focus:border-brand-primary disabled:opacity-50 resize-none"
        />
      ) : (
        <input
          id={id}
          type={type}
          value={value}
          onChange={(event) => onChange(event.target.value.substring(0, maxLength || 100))}
          disabled={disabled}
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck={false}
          className="w-full px-2 py-3 text-base bg-transparent border-b border-line text-foreground transition-all outline-none focus:border-brand-primary disabled:opacity-50"
        />
      )}
    </div>
  );
}

function ContactAddOverlay({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (contact: { name: string; email: string; avatar?: string }) => void;
}) {
  const titleId = useId();
  const fileRef = useRef<HTMLInputElement>(null);
  const initialColors = useMemo(() => hashAvatarColors("new-contact"), []);
  const [view, setView] = useState<"details" | "colors" | "field">("details");
  const [moreDetails, setMoreDetails] = useState(false);
  const [saving, setSaving] = useState(false);
  const [emailError, setEmailError] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [blocked, setBlocked] = useState(false);
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [avatarBackground, setAvatarBackground] = useState(`#${initialColors.bg}`);
  const [avatarText, setAvatarText] = useState(`#${initialColors.text}`);
  const [customFields, setCustomFields] = useState<Array<{ key: string; name: string; value: string }>>([]);
  const [fieldDraft, setFieldDraft] = useState({ key: "", name: "" });
  const [extra, setExtra] = useState<Record<string, string>>({});

  useEscape(() => {
    if (!saving) onClose();
  });

  const title =
    view === "colors" ? "Avatar colors" : view === "field" ? "Create contact field" : "Add contact";

  const previewAvatar = avatarUrl || avatarUrlFor(name || "Visitor", avatarBackground, avatarText);

  const saveContact = () => {
    if (saving) return;
    if (!isValidEmail(email)) {
      setEmailError("Enter a valid email address.");
      return;
    }
    setEmailError("");
    setSaving(true);
    onAdd({
      name: name.trim(),
      email: email.trim().toLowerCase(),
      avatar: avatarUrl || avatarUrlFor(name.trim(), avatarBackground, avatarText),
    });
  };

  return (
    <div className="fixed inset-0 z-[140] flex items-center justify-center p-4">
      <button
        type="button"
        tabIndex={-1}
        disabled={saving}
        aria-label={`Close ${title}`}
        onClick={() => {
          if (!saving) onClose();
        }}
        className="absolute inset-0 bg-black/40"
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        aria-busy={saving || undefined}
        className="relative w-full overflow-y-auto bg-surface-container-high text-foreground outline-none p-5 sm:p-6 max-h-[85dvh] rounded-[28px] max-w-lg"
        style={{ fontFamily: "var(--theme-body, var(--font-league-spartan))" }}
      >
        <div className="flex items-center justify-between mb-5 gap-4">
          <h2 id={titleId} className="text-xl font-light">
            {title}
          </h2>
          <button
            type="button"
            disabled={saving}
            aria-label="Close"
            onClick={() => {
              if (!saving) onClose();
            }}
            className="shrink-0 rounded-full text-text-400 focus-visible:outline-2 focus-visible:outline-current p-1"
          >
            <CloseIcon size={22} />
          </button>
        </div>

        {view !== "details" && (
          <button type="button" className="md-button mb-5" data-variant="outline" onClick={() => setView("details")}>
            <BackIcon />
            <span className="relative z-10">Back</span>
          </button>
        )}

        {view === "field" ? (
          <div className="space-y-5">
            <ContactField
              label="Field name"
              maxLength={60}
              value={fieldDraft.name}
              autoFocus
              onChange={(value) =>
                setFieldDraft({
                  name: value,
                  key: value
                    .toLowerCase()
                    .replace(/[^a-z0-9]+/g, "_")
                    .replace(/^_+|_+$/g, "")
                    .slice(0, 40),
                })
              }
            />
            <ContactField
              label="Field key"
              maxLength={40}
              value={fieldDraft.key}
              onChange={(value) => setFieldDraft((prev) => ({ ...prev, key: value.toLowerCase().replace(/[^a-z0-9_]/g, "") }))}
            />
            <button
              type="button"
              className="md-button w-full"
              data-variant="primary"
              disabled={!fieldDraft.name.trim() || !/^[a-z][a-z0-9_]*$/.test(fieldDraft.key)}
              onClick={() => {
                const key = fieldDraft.key;
                if (!key || customFields.some((field) => field.key === key)) {
                  setView("details");
                  setMoreDetails(true);
                  setFieldDraft({ key: "", name: "" });
                  return;
                }
                setCustomFields((prev) => [...prev, { key, name: fieldDraft.name.trim(), value: "" }]);
                setExtra((prev) => ({ ...prev, [key]: "" }));
                setFieldDraft({ key: "", name: "" });
                setMoreDetails(true);
                setView("details");
              }}
            >
              <span className="relative z-10 flex items-center justify-center gap-2">
                <span className="inline-flex items-center justify-center gap-2">Create field</span>
              </span>
            </button>
          </div>
        ) : view === "colors" ? (
          <div className="space-y-6">
            <div className="flex flex-col items-center gap-3">
              <span className="relative size-20 shrink-0 inline-flex">
                <img
                  src={avatarUrlFor(name || "Visitor", avatarBackground, avatarText)}
                  className="size-full object-cover rounded-full workspace-avatar bg-subtle"
                  alt=""
                />
              </span>
              <p className="text-center break-words">{name || "Avatar initials"}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-3">
              {AVATAR_COLORS.map((swatch) => {
                const selected = avatarBackground.toUpperCase() === `#${swatch.bg}`;
                return (
                  <button
                    key={swatch.bg}
                    type="button"
                    aria-label={`Use ${swatch.name} avatar colors`}
                    aria-pressed={selected}
                    className="flex flex-col items-center gap-2 p-1 text-xs text-text-500"
                    onClick={() => {
                      setAvatarBackground(`#${swatch.bg}`);
                      setAvatarText(`#${swatch.text}`);
                    }}
                  >
                    <span
                      style={{ background: `#${swatch.bg}`, color: `#${swatch.text}` }}
                      className={`grid size-10 place-items-center rounded-full workspace-avatar text-base ${
                        selected ? "ring-2 ring-brand-primary ring-offset-2 ring-offset-surface-container-high" : ""
                      }`}
                    >
                      AB
                    </span>
                    <span>{swatch.name}</span>
                  </button>
                );
              })}
            </div>
            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <ContactField
                label="Background color"
                value={avatarBackground}
                maxLength={7}
                onChange={(value) => setAvatarBackground(normalizeHexColor(value))}
              />
              <ContactField
                label="Text color"
                value={avatarText}
                maxLength={7}
                onChange={(value) => setAvatarText(normalizeHexColor(value))}
              />
            </div>
            <button
              type="button"
              className="md-button w-full"
              data-variant="primary"
              disabled={!isHexColor(avatarBackground) || !isHexColor(avatarText)}
              onClick={() => setView("details")}
            >
              <span className="relative z-10 flex items-center justify-center gap-2">
                <span className="inline-flex items-center justify-center gap-2">Save Changes</span>
              </span>
            </button>
          </div>
        ) : (
          <div className="space-y-6">
            <div className="flex items-center gap-4">
              <span className="relative inline-flex shrink-0">
                <span className="relative size-12 shrink-0 inline-flex">
                  <img src={previewAvatar} className="size-full object-cover rounded-full workspace-avatar bg-subtle" alt="" />
                </span>
                <button
                  type="button"
                  aria-label="Upload photo"
                  title="Upload photo"
                  className="absolute -bottom-1 -right-1 grid size-6 place-items-center rounded-full border border-line bg-surface-container-high text-foreground disabled:opacity-50"
                  disabled={saving}
                  onClick={() => fileRef.current?.click()}
                >
                  <CameraIcon />
                </button>
                {avatarUrl ? (
                  <button
                    type="button"
                    aria-label="Remove photo"
                    title="Remove photo"
                    disabled={saving}
                    onClick={() => setAvatarUrl("")}
                    className="absolute -top-1 -right-1 grid size-5 place-items-center rounded-full bg-surface-container-high text-danger disabled:opacity-50"
                  >
                    <CloseIcon size={16} />
                  </button>
                ) : null}
              </span>
              <button
                type="button"
                className="md-button"
                data-variant="outline"
                disabled={saving}
                onClick={() => setView("colors")}
              >
                <PaletteIcon />
                <span className="relative z-10">Choose avatar colors</span>
              </button>
            </div>

            <input
              ref={fileRef}
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (!file) return;
                setAvatarUrl(URL.createObjectURL(file));
              }}
            />

            <ContactField label="Full name" maxLength={120} value={name} onChange={setName} disabled={saving} autoFocus />
            <ContactField
              label="Email"
              maxLength={254}
              value={email}
              onChange={(value) => {
                setEmail(value);
                if (emailError) setEmailError("");
              }}
              type="email"
              disabled={saving}
            />
            {emailError ? (
              <p role="alert" className="text-sm text-danger">
                {emailError}
              </p>
            ) : null}

            <button
              type="button"
              role="checkbox"
              aria-checked={blocked}
              disabled={saving}
              onClick={() => setBlocked((value) => !value)}
              className="inline-flex items-center gap-3 text-base text-left disabled:opacity-50"
            >
              <span
                className={`size-5 shrink-0 rounded-full flex items-center justify-center ${
                  blocked ? "text-brand-primary" : "border border-line text-transparent"
                }`}
              >
                {blocked ? <CheckCircleIcon /> : null}
              </span>
              <span>Block widget access</span>
            </button>

            <button
              type="button"
              aria-expanded={moreDetails}
              onClick={() => setMoreDetails((value) => !value)}
              className="md-button w-full"
              data-variant="outline"
            >
              {moreDetails ? <MinusIcon /> : <PlusIcon />}
              <span className="relative z-10">{moreDetails ? "Show fewer details" : "Add more details"}</span>
            </button>

            {moreDetails ? (
              <div className="space-y-5">
                <ContactField label="Mobile number" type="tel" maxLength={30} value={phone} onChange={setPhone} />
                <ContactField label="Address" multiline maxLength={500} value={address} onChange={setAddress} />
                {customFields.map((field) => (
                  <ContactField
                    key={field.key}
                    label={field.name}
                    maxLength={1000}
                    value={extra[field.key] || ""}
                    onChange={(value) => setExtra((prev) => ({ ...prev, [field.key]: value }))}
                  />
                ))}
                <button type="button" onClick={() => setView("field")} className="md-button" data-variant="outline">
                  <PlusIcon />
                  <span className="relative z-10">Create custom field</span>
                </button>
              </div>
            ) : null}

            <button
              type="button"
              className="md-button w-full"
              data-variant="primary"
              disabled={saving || !name.trim()}
              aria-busy={saving || undefined}
              onClick={saveContact}
            >
              <span className="relative z-10 flex items-center justify-center gap-2">
                <span className="inline-flex items-center justify-center gap-2">Save contact</span>
              </span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

function ContactDeleteOverlay({
  target,
  onClose,
  onConfirm,
}: {
  target: SandboxContact | null;
  onClose: () => void;
  onConfirm: () => void;
}) {
  useEscape(onClose);
  const name = target?.name || "this contact";

  return (
    <PopupShell title="Delete contact" onClose={onClose} maxWidth="max-w-sm">
      <div className="flex flex-col gap-5 px-5 pb-5">
        <p className="text-base text-text-500">
          Remove <span className="text-foreground">{name}</span> from this workspace? Conversations stay in inbox.
        </p>
        <div className="flex items-center justify-end gap-2">
          <button type="button" className="md-button" data-variant="tonal" onClick={onClose}>
            <span className="relative z-10">Cancel</span>
          </button>
          <button type="button" className="md-button" data-variant="primary" onClick={onConfirm}>
            <span className="relative z-10">Delete</span>
          </button>
        </div>
      </div>
    </PopupShell>
  );
}

function CloudClearOverlay({ onClose }: { onClose: () => void }) {
  useEscape(onClose);
  return (
    <PopupShell title="Remove unused files?" onClose={onClose} maxWidth="max-w-sm">
      <div className="flex flex-col gap-5 px-5 pb-5">
        <p className="text-base text-text-500">
          This removes up to 20 unused files. Linked contact photos, settings images and conversation
          attachments remain protected. Repeat if more unused files remain.
        </p>
        <p className="text-sm text-text-400">Sandbox preview. Files are not deleted.</p>
        <div className="flex items-center justify-end gap-2">
          <button type="button" className="md-button" data-variant="tonal" onClick={onClose}>
            <span className="relative z-10">Cancel</span>
          </button>
          <button type="button" className="md-button" data-variant="primary" onClick={onClose}>
            <span className="relative z-10">Continue</span>
          </button>
        </div>
      </div>
    </PopupShell>
  );
}

const BILLING_TOPUP_AMOUNTS = [5, 10, 25, 50, 100, 250];

function BillingFundOverlay({ onClose }: { onClose: () => void }) {
  const [amount, setAmount] = useState(25);
  useEscape(onClose);
  return (
    <PopupShell title="Fund wallet" onClose={onClose} maxWidth="max-w-md">
      <div className="flex flex-col gap-5 px-5 pb-5">
        <p className="text-base text-text-500">
          Top-up amount (USD) · $5 minimum. Your wallet updates once TruHuddle confirms the payment.
        </p>
        <div className="flex flex-wrap gap-2">
          {BILLING_TOPUP_AMOUNTS.map((value) => (
            <button
              key={value}
              type="button"
              className="md-button"
              data-variant={amount === value ? "primary" : "outline"}
              onClick={() => setAmount(value)}
            >
              <span className="relative z-10 money-amount">${value}</span>
            </button>
          ))}
        </div>
        <p className="text-sm text-text-400">Sandbox preview. No payments are collected.</p>
        <div className="flex items-center justify-end gap-2">
          <button type="button" className="md-button" data-variant="tonal" onClick={onClose}>
            <span className="relative z-10">Close top-up</span>
          </button>
          <button type="button" className="md-button" data-variant="primary" onClick={onClose}>
            <span className="relative z-10">Confirm purchase</span>
          </button>
        </div>
      </div>
    </PopupShell>
  );
}

function BillingUsageOverlay({ onClose }: { onClose: () => void }) {
  useEscape(onClose);
  const rows = [
    { label: "AI usage billed by tokens", value: "From wallet credits" },
    { label: "Connected calls", value: "Per participant minute" },
    { label: "Extra seats", value: "$9.99 / month each" },
    { label: "Monthly usage minimum", value: "$1.00" },
  ];
  return (
    <PopupShell title="Usage rates" onClose={onClose} maxWidth="max-w-md">
      <div className="flex flex-col gap-5 px-5 pb-5">
        <p className="text-base text-text-500">
          Review usage rates, add credits or buy extra capacity. AI credits are billed in USD.
        </p>
        <ul className="divide-y divide-line-soft rounded-2xl bg-subtle px-4">
          {rows.map((row) => (
            <li key={row.label} className="flex items-start justify-between gap-3 py-3">
              <span className="min-w-0 flex-1 text-text-500">{row.label}</span>
              <span className="shrink-0 text-end text-foreground">{row.value}</span>
            </li>
          ))}
        </ul>
        <div className="flex items-center justify-end">
          <button type="button" className="md-button" data-variant="primary" onClick={onClose}>
            <span className="relative z-10">Done</span>
          </button>
        </div>
      </div>
    </PopupShell>
  );
}

function BillingPlanOverlay({ onClose }: { onClose: () => void }) {
  useEscape(onClose);
  const plans = [
    {
      name: "Startup",
      price: "$29 / month",
      detail: "3 seats · 5,000 conversations · 1 GB storage",
    },
    {
      name: "Enterprise",
      price: "Custom",
      detail: "5 seats · Unlimited conversations · 50 GB storage",
    },
  ];
  return (
    <PopupShell title="Workspace plans" onClose={onClose} maxWidth="max-w-md">
      <div className="flex flex-col gap-5 px-5 pb-5">
        <p className="text-base text-text-500">
          An active paid plan enables its workspace tools and included seats. AI usage is paid from
          workspace credits.
        </p>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {plans.map((plan) => (
            <div key={plan.name} className="rounded-2xl bg-subtle p-4">
              <p className="text-base text-foreground">{plan.name}</p>
              <p className="mt-2 text-xl text-foreground">
                <span className="money-amount">{plan.price}</span>
              </p>
              <p className="mt-2 text-sm text-text-500">{plan.detail}</p>
            </div>
          ))}
        </div>
        <p className="text-sm text-text-400">Sandbox preview. No payments are collected.</p>
        <div className="flex items-center justify-end gap-2">
          <button type="button" className="md-button" data-variant="tonal" onClick={onClose}>
            <span className="relative z-10">Back to wallet</span>
          </button>
          <button type="button" className="md-button" data-variant="primary" onClick={onClose}>
            <span className="relative z-10">Compare paid plans</span>
          </button>
        </div>
      </div>
    </PopupShell>
  );
}

function splitRailHtml(railHtml: string) {
  if (typeof document === "undefined" || !railHtml) {
    return { headerStart: "", nav: "", actions: "" };
  }
  const wrap = document.createElement("div");
  wrap.innerHTML = railHtml;

  const header = wrap.querySelector(".workspace-rail-header");
  const trigger =
    header?.querySelector(".md-workspace-trigger") ||
    header?.querySelector(".md-rail-logo") ||
    null;
  const headerStart = trigger?.outerHTML || "";

  const navEl = wrap.querySelector(".md-rail-nav");
  if (navEl) {
    navEl.classList.add("md-rail-labeled");
    navEl.querySelectorAll<HTMLElement>(":scope > a.md-nav-item > span.truncate").forEach((label) => {
      label.hidden = false;
      label.style.display = "";
    });
    navEl.querySelectorAll<HTMLAnchorElement>("a.md-nav-item").forEach((item) => {
      item.removeAttribute("title");
    });
  }
  const nav = navEl?.outerHTML || "";

  const actionsHost = wrap.querySelector(".md-rail-actions");
  const actionBits: string[] = [];
  actionsHost?.querySelectorAll(":scope > *").forEach((node) => {
    if (!(node instanceof HTMLElement)) return;
    const label = node.getAttribute("aria-label") || "";
    if (label === "Collapse navigation" || label === "Expand navigation") return;
    actionBits.push(node.outerHTML);
  });

  return { headerStart, nav, actions: actionBits.join("") };
}

function NavigationDrawer({
  railHtml,
  onClose,
  onOpenOverlay,
}: {
  railHtml: string;
  onClose: () => void;
  onOpenOverlay?: (kind: Exclude<SandboxOverlay, null | "navigation">) => void;
}) {
  const router = useRouter();
  const hostRef = useRef<HTMLDivElement>(null);
  const parts = useMemo(() => splitRailHtml(railHtml), [railHtml]);
  useEscape(onClose);

  // Close mobile drawer when the viewport jumps back to desktop — same as TruHuddle JS.
  useEffect(() => {
    const media = window.matchMedia("(min-width: 768px)");
    const onChange = () => {
      if (media.matches) onClose();
    };
    onChange();
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [onClose]);

  useEffect(() => {
    const host = hostRef.current;
    if (!host) return;

    host.querySelectorAll(".md-rail-nav").forEach((nav) => {
      nav.classList.add("md-rail-labeled");
    });
    host.querySelectorAll(".workspace-secondary > span, .md-workspace-name").forEach((el) => {
      if (el instanceof HTMLElement) {
        el.hidden = false;
        el.style.display = "";
      }
    });
    // TruHuddle keeps Search tools for the drawer even though desktop CSS hides it.
    host.querySelectorAll<HTMLElement>(".workspace-drawer-search").forEach((el) => {
      el.style.display = "flex";
    });

    const onClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      if (!target) return;

      const anchor = target.closest("a[href]") as HTMLAnchorElement | null;
      if (anchor) {
        const href = anchor.getAttribute("href");
        if (href && !href.startsWith("http") && !href.startsWith("mailto:") && !href.startsWith("#")) {
          event.preventDefault();
          onClose();
          router.push(href);
          return;
        }
      }

      const button = target.closest("button") as HTMLButtonElement | null;
      if (!button) return;

      const label = button.getAttribute("aria-label") || "";
      const text = button.textContent?.replace(/\s+/g, " ").trim() || "";

      if (
        label === "Open navigation" ||
        label === "Collapse navigation" ||
        label === "Expand navigation" ||
        label === "Close" ||
        label === "Close Navigation"
      ) {
        event.preventDefault();
        onClose();
        return;
      }

      const openKind = (kind: Exclude<SandboxOverlay, null | "navigation">) => {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        window.setTimeout(() => onOpenOverlay?.(kind), 0);
      };

      if (label === "Find a page or tool" || button.classList.contains("workspace-drawer-search")) {
        openKind("search");
        return;
      }
      if (label === "Notifications") {
        openKind("notifications");
        return;
      }
      if (label === "Workspace assistant" || label === "AI Agents") {
        openKind("assistant");
        return;
      }
      if (label === "Language") {
        openKind("language");
        return;
      }
      if (label === "Switch workspace") {
        openKind("workspace");
        return;
      }
      if (label === "Log out") {
        event.preventDefault();
        onClose();
        void (async () => {
          try {
            await signOut();
          } catch {
            /* still leave */
          }
          window.location.href = "/auth";
        })();
        return;
      }
      if (
        text.includes("Your account") ||
        (label && label !== "Log out" && button.querySelector("img") && text.toLowerCase().includes("account"))
      ) {
        openKind("account");
        return;
      }
    };

    host.addEventListener("click", onClick);
    return () => host.removeEventListener("click", onClick);
  }, [onClose, onOpenOverlay, router, parts]);

  // TruHuddle dialog: placement="start" → md-navigation-drawer (from dump JS).
  return (
    <div className="fixed inset-0 z-[140] flex items-stretch justify-start">
      <button
        type="button"
        tabIndex={-1}
        aria-label="Close Navigation"
        className="absolute inset-0 bg-black/40"
        onClick={onClose}
      />
      <div
        ref={hostRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Navigation"
        className="md-navigation-drawer relative z-[141] flex flex-col overflow-y-auto bg-surface-container-high text-foreground outline-none"
        style={{ fontFamily: "var(--theme-body, var(--font-league-spartan))" }}
      >
        <div className="mb-5 flex shrink-0 items-center justify-between gap-2">
          {parts.headerStart ? (
            <div className="min-w-0 flex-1" dangerouslySetInnerHTML={{ __html: parts.headerStart }} />
          ) : (
            <h2 className="text-xl font-light">Navigation</h2>
          )}
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-full text-text-400 focus-visible:outline-2 focus-visible:outline-current"
          >
            <CloseIcon size={22} />
          </button>
        </div>
        {parts.nav ? <div dangerouslySetInnerHTML={{ __html: parts.nav }} /> : null}
        {parts.actions ? (
          <div className="workspace-drawer-actions mt-auto pt-6" dangerouslySetInnerHTML={{ __html: parts.actions }} />
        ) : null}
      </div>
    </div>
  );
}

const WIDGET_TEAM_AVATARS = [
  "/assets/sandbox/amara.webp",
  "/assets/sandbox/arjun.webp",
  "/assets/sandbox/lea.webp",
] as const;

/** Classic preview chrome close — exact path from TruHuddle widget a5 header (not Hugeicons). */
function WidgetChromeCloseIcon() {
  return (
    <svg aria-hidden="true" width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7">
      <path d="m6 6 12 12M6 18 18 6" />
    </svg>
  );
}

/** f.eX / 39011 — chevron used on Send us a message + suggestion rows. */
function WidgetChevronIcon({ size = 18, className }: { size?: number; className?: string }) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      color="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path
        d="M9.00005 6C9.00005 6 15 10.4189 15 12C15 13.5812 9 18 9 18"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
    </svg>
  );
}

/** f.Bb / 77246 — search. */
function WidgetSearchIcon({ size = 17 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" color="currentColor" aria-hidden="true">
      <path d="M17 17L21 21" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
      <path
        d="M19 11C19 6.58172 15.4183 3 11 3C6.58172 3 3 6.58172 3 11C3 15.4183 6.58172 19 11 19C15.4183 19 19 15.4183 19 11Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
    </svg>
  );
}

/** f.pQ — back chevron. */
function WidgetBackIcon({ size = 20 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" color="currentColor" aria-hidden="true">
      <path
        d="M15 6C15 6 9.00001 10.4189 9 12C8.99999 13.5812 15 18 15 18"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
    </svg>
  );
}

function WidgetHomeIcon({ size = 17 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" color="currentColor" aria-hidden="true">
      <path d="M10 6C10 3.79086 8.20914 2 6 2C3.79086 2 2 3.79086 2 6C2 8.20914 3.79086 10 6 10C8.20914 10 10 8.20914 10 6Z" stroke="currentColor" strokeWidth="1.5" />
      <path d="M10 18C10 15.7909 8.20914 14 6 14C3.79086 14 2 15.7909 2 18C2 20.2091 3.79086 22 6 22C8.20914 22 10 20.2091 10 18Z" stroke="currentColor" strokeWidth="1.5" />
      <path d="M22 6C22 3.79086 20.2091 2 18 2C15.7909 2 14 3.79086 14 6C14 8.20914 15.7909 10 18 10C20.2091 10 22 8.20914 22 6Z" stroke="currentColor" strokeWidth="1.5" />
      <path d="M22 18C22 15.7909 20.2091 14 18 14C15.7909 14 14 15.7909 14 18C14 20.2091 15.7909 22 18 22C20.2091 22 22 20.2091 22 18Z" stroke="currentColor" strokeWidth="1.5" />
    </svg>
  );
}

/** Nav Messages uses C.A / 75471 (same paths as previous WidgetMessagesIcon). */
function WidgetMessagesIcon({ size = 17 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" color="currentColor" aria-hidden="true">
      <path d="M11 5.5L21 5.5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
      <path
        d="M5.4 16.8926C6.46667 17.607 7 17.9642 7 18.5C7 19.0358 6.46667 19.393 5.4 20.1074C4.33333 20.8218 3.8 21.1789 3.4 20.9111C3 20.6432 3 19.9288 3 18.5C3 17.0712 3 16.3568 3.4 16.0889C3.8 15.8211 4.33333 16.1782 5.4 16.8926Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.5"
      />
      <path
        d="M5.4 3.89263C6.46667 4.60702 7 4.96421 7 5.5C7 6.03579 6.46667 6.39298 5.4 7.10737C4.33333 7.82176 3.8 8.17895 3.4 7.91105C3 7.64316 3 6.92877 3 5.5C3 4.07123 3 3.35684 3.4 3.08895C3.8 2.82105 4.33333 3.17824 5.4 3.89263Z"
        stroke="currentColor"
        strokeLinecap="round"
        strokeWidth="1.5"
      />
      <path d="M11 12L21 12" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
      <path d="M11 18.5L21 18.5" stroke="currentColor" strokeLinecap="round" strokeWidth="1.5" />
    </svg>
  );
}

function WidgetProfileIcon({ size = 17 }: { size?: number }) {
  return (
    <svg xmlns="http://www.w3.org/2000/svg" width={size} height={size} viewBox="0 0 24 24" fill="none" color="currentColor" aria-hidden="true">
      <path
        d="M20 21.0001C19.713 17.269 16.7289 14.3151 12.995 14.0662L12 13.9999C11.6446 14.0096 11.3134 14.0225 11.0008 14.0378C7.3 14.2192 4.28417 17.3057 4 21.0001"
        stroke="currentColor"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="1.5"
      />
      <circle cx="12" cy="6.99988" r="4" stroke="currentColor" strokeLinecap="round" strokeLinejoin="round" strokeWidth="1.5" />
    </svg>
  );
}

function WidgetField({
  label,
  value,
  placeholder,
  type = "text",
}: {
  label: string;
  value: string;
  placeholder?: string;
  type?: string;
}) {
  const id = useId();
  return (
    <div className="space-y-2 flex-1 w-full">
      <label htmlFor={id} className="text-base text-text-500 block">
        {label}
      </label>
      <input
        id={id}
        type={type}
        value={value}
        placeholder={placeholder}
        readOnly
        autoComplete="off"
        spellCheck={false}
        onChange={() => {}}
        className="w-full px-2 py-3 text-base bg-transparent border-b border-line text-foreground transition-all outline-none focus:border-brand-primary disabled:opacity-50 cursor-default"
      />
    </div>
  );
}

function WidgetSwitchRow({
  title,
  subtitle,
  value,
  onChange,
  disabled = false,
}: {
  title: string;
  subtitle: string;
  value: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
}) {
  return (
    <div className="flex items-center justify-between gap-4 py-2 mt-2">
      <div className="flex flex-col">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <span className="text-base text-foreground tracking-tight">{title}</span>
        </div>
        <span className="text-base text-text-500">{subtitle}</span>
      </div>
      <button
        type="button"
        role="switch"
        aria-label={title}
        aria-checked={value}
        disabled={disabled}
        onClick={() => onChange(!value)}
        className="md-switch"
      >
        <span className="md-switch-thumb" />
      </button>
    </div>
  );
}

function WidgetPreviewOverlay({
  appearance,
  onClose,
}: {
  appearance: WidgetPreviewAppearance;
  onClose: () => void;
}) {
  const [tab, setTab] = useState<"Home" | "Messages" | "Profile">("Home");
  const [messageSounds, setMessageSounds] = useState(true);
  const [notifications, setNotifications] = useState(true);
  useEscape(onClose);

  const starters = appearance.starters.slice(0, 3);
  const placementClass =
    appearance.placement === "left" ? "min-[481px]:left-6" : "min-[481px]:right-6";
  const onHome = tab === "Home";

  const chromeClose = (
    <button type="button" aria-label="Close support" onClick={onClose} className="rounded-full p-1">
      <WidgetChromeCloseIcon />
    </button>
  );

  return (
    <aside
      aria-label="Widget preview"
      className={`fixed inset-0 z-[120] flex flex-col overflow-hidden bg-surface min-[481px]:inset-auto min-[481px]:bottom-20 min-[481px]:h-[608px] min-[481px]:max-h-[calc(100dvh-7rem)] min-[481px]:w-92 min-[481px]:rounded-3xl md-popup ${placementClass}`}
    >
      <div className="min-h-0 flex-1">
        <div
          className="support-widget relative flex h-full min-h-0 flex-col bg-surface text-foreground"
          data-blog-theme="light"
          data-branding={appearance.branding ? "shown" : "hidden"}
          data-borderless-cards="true"
        >
          {!onHome ? (
            <header className="flex shrink-0 items-center justify-between gap-2 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2">
                {tab === "Profile" ? (
                  <button
                    type="button"
                    aria-label="Back"
                    onClick={() => setTab("Home")}
                    className="rounded-full p-1"
                  >
                    <WidgetBackIcon size={20} />
                  </button>
                ) : null}
                <p className="truncate">{tab}</p>
              </div>
              <div className="flex shrink-0 items-center gap-3">{chromeClose}</div>
            </header>
          ) : null}

          <div className="relative min-h-0 flex-1 flex flex-col">
            <main className="flex min-h-0 flex-1 flex-col overflow-x-hidden overflow-y-auto overscroll-none">
              {onHome ? (
                <>
                  <div
                    className="shrink-0"
                    style={{
                      background: "linear-gradient(180deg,var(--ui-brand-primary) 55%,var(--ui-surface) 100%)",
                    }}
                  >
                    <header className="flex shrink-0 items-center justify-between gap-2 px-4 pb-3 pt-6 text-white">
                      <div className="flex min-w-0 items-center gap-2">
                        <div className="flex items-center">
                          <div className="flex -space-x-2">
                            {WIDGET_TEAM_AVATARS.map((src) => (
                              <img
                                key={src}
                                src={src}
                                alt="Support agent"
                                className="size-9 rounded-full object-cover"
                              />
                            ))}
                          </div>
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-3">{chromeClose}</div>
                    </header>
                    <div className="px-5 pb-5 pt-9">
                      <h1 className="space-y-1 break-words text-3xl text-white">
                        <span className="block">{appearance.greeting}</span>
                        {appearance.headline ? (
                          <span className="block">{appearance.headline}</span>
                        ) : null}
                      </h1>
                      <button
                        type="button"
                        className="mt-10 flex w-full items-center justify-between gap-3 widget-standard-card rounded-2xl bg-surface p-4 text-start text-foreground"
                      >
                        <span>
                          <span className="block text-base">Send us a message</span>
                          <span className="block text-sm text-text-500">
                            We{"\u2019"}ll reply as soon as we can
                          </span>
                        </span>
                        <WidgetChevronIcon size={20} className="shrink-0 text-brand-primary" />
                      </button>
                    </div>
                  </div>
                  {starters.length ? (
                    <div className="px-5 pb-5 pt-3">
                      <div
                        aria-label="Suggested start messages"
                        className="widget-standard-card widget-standard-suggestions overflow-hidden rounded-2xl bg-surface"
                      >
                        {starters.map((starter) => (
                          <button
                            key={starter}
                            type="button"
                            className="flex w-full min-w-0 items-center gap-3 px-4 py-3 text-start text-sm hover:bg-subtle disabled:opacity-50"
                          >
                            <span className="min-w-0 flex-1 truncate">{starter}</span>
                            <WidgetChevronIcon size={18} className="shrink-0 text-text-500" />
                          </button>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </>
              ) : tab === "Messages" ? (
                <div className="flex min-h-full flex-col gap-3 px-5 pb-5 pt-4">
                  <label className="flex items-center gap-2 rounded-full bg-subtle px-4 py-2">
                    <WidgetSearchIcon size={17} />
                    <input
                      type="search"
                      aria-label="Search messages"
                      placeholder="Search conversations"
                      maxLength={100}
                      className="min-w-0 flex-1 bg-transparent outline-none"
                    />
                  </label>
                  <p className="m-auto py-4 text-center text-sm text-text-500">No conversations yet.</p>
                </div>
              ) : (
                <div className="space-y-3 px-5 pb-5">
                  <div className="py-2">
                    <WidgetField label="Name" value="Guest" />
                  </div>
                  <div className="py-2">
                    <WidgetField
                      label="Email"
                      value=""
                      type="email"
                      placeholder="Add an email when you start a conversation"
                    />
                  </div>
                  <button type="button" className="text-sm text-brand-primary disabled:opacity-50">
                    Clear session
                  </button>
                  <WidgetSwitchRow
                    title="Message sounds"
                    subtitle="Play sounds for replies and incoming calls."
                    value={messageSounds}
                    onChange={setMessageSounds}
                  />
                  <WidgetSwitchRow
                    title="Notifications"
                    subtitle="Show an unread badge on the launcher."
                    value={notifications}
                    onChange={setNotifications}
                  />
                </div>
              )}
            </main>

            <nav aria-label="Support" className="widget-navigation grid shrink-0 grid-cols-3 bg-surface">
              {(
                [
                  { name: "Home" as const, icon: <WidgetHomeIcon size={17} /> },
                  { name: "Messages" as const, icon: <WidgetMessagesIcon size={17} /> },
                  { name: "Profile" as const, icon: <WidgetProfileIcon size={17} /> },
                ] as const
              ).map((item) => (
                <button
                  key={item.name}
                  type="button"
                  aria-current={tab === item.name ? "page" : undefined}
                  onClick={() => setTab(item.name)}
                  className={`flex min-w-0 flex-col items-center gap-0.5 px-1 pb-1.5 pt-2.5 text-xs ${
                    tab === item.name ? "text-brand-primary" : "text-text-600"
                  }`}
                >
                  <span className="relative">{item.icon}</span>
                  {item.name}
                </button>
              ))}
            </nav>

            {appearance.branding ? (
              <footer className="shrink-0 bg-surface px-3 py-1 text-xs text-text-500">
                <a
                  href="https://truhuddle.com"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-center gap-1 rounded-full focus-visible:outline focus-visible:outline-1 focus-visible:outline-current"
                >
                  <span>Powered by</span>
                  <img src="/assets/sandbox/truhuddle.avif" alt="" className="size-3.5 object-contain" />
                  <span>TruHuddle</span>
                </a>
              </footer>
            ) : null}
          </div>
        </div>
      </div>
    </aside>
  );
}
