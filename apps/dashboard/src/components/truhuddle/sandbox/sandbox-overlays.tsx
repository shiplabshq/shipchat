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
  { id: "members", href: "/members", label: "Team", hint: "Who can answer customers" },
  { id: "settings", href: "/settings", label: "Settings", hint: "Account preferences" },
  { id: "integrations", href: "/integrations", label: "Integrations", hint: "Connected apps" },
  { id: "developer", href: "/developer", label: "Developer", hint: "API keys and webhooks" },
  { id: "billing", href: "/billing", label: "Billing", hint: "Plan and invoices" },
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
  | null;

export type SandboxContact = {
  name: string;
  email: string;
  avatar: string;
};

type Props = {
  open: SandboxOverlay;
  onClose: () => void;
  railHtml?: string;
  onOpenOverlay?: (kind: Exclude<SandboxOverlay, null | "navigation">) => void;
  contacts?: SandboxContact[];
  contactDeleteTarget?: SandboxContact | null;
  onContactSelect?: (email: string) => void;
  onContactAdd?: (contact: { name: string; email: string }) => void;
  onContactDeleteConfirm?: () => void;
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

function ContactAddOverlay({
  onClose,
  onAdd,
}: {
  onClose: () => void;
  onAdd: (contact: { name: string; email: string }) => void;
}) {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const nameRef = useRef<HTMLInputElement>(null);
  useEscape(onClose);
  useEffect(() => {
    nameRef.current?.focus();
  }, []);

  const canSubmit = name.trim().length > 0 && email.trim().includes("@");

  return (
    <PopupShell title="Add contact" onClose={onClose} maxWidth="max-w-md">
      <form
        className="flex flex-col gap-4 px-5 pb-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (!canSubmit) return;
          onAdd({ name: name.trim(), email: email.trim().toLowerCase() });
        }}
      >
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-text-500">Name</span>
          <input
            ref={nameRef}
            value={name}
            onChange={(event) => setName(event.target.value)}
            className="md-command-input w-full rounded-xl bg-subtle px-3 py-2.5 text-base text-foreground outline-none focus:ring-1 focus:ring-line"
            placeholder="Full name"
            autoComplete="name"
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className="text-sm text-text-500">Email</span>
          <input
            type="email"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            className="md-command-input w-full rounded-xl bg-subtle px-3 py-2.5 text-base text-foreground outline-none focus:ring-1 focus:ring-line"
            placeholder="name@example.com"
            autoComplete="email"
          />
        </label>
        <div className="flex items-center justify-end gap-2 pt-1">
          <button type="button" className="md-button" data-variant="tonal" onClick={onClose}>
            <span className="relative z-10">Cancel</span>
          </button>
          <button type="submit" className="md-button" data-variant="primary" disabled={!canSubmit}>
            <span className="relative z-10">Add contact</span>
          </button>
        </div>
      </form>
    </PopupShell>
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

    // Dump JS renders labeled nav inside the drawer.
    host.querySelectorAll(".md-rail-nav").forEach((nav) => {
      nav.classList.add("md-rail-labeled");
    });
    host.querySelectorAll(".workspace-secondary > span, .md-workspace-name").forEach((el) => {
      if (el instanceof HTMLElement) el.style.display = "";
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
  }, [onClose, onOpenOverlay, router, railHtml]);

  // TruHuddle dialog: placement="start" → md-navigation-drawer (from dump JS).
  return (
    <div className="pointer-events-auto fixed inset-0 z-[140] flex items-stretch justify-start">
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
        className="md-navigation-drawer md-popup relative z-[141] flex h-full max-h-[100dvh] flex-col overflow-y-auto bg-surface-container-high text-foreground outline-none"
        style={{ fontFamily: "var(--theme-body, var(--font-league-spartan))" }}
      >
        <div className="mb-4 flex shrink-0 items-center justify-between gap-2 px-1">
          <h2 className="min-w-0 flex-1 text-xl font-light tracking-tight text-foreground">Navigation</h2>
          <button
            type="button"
            aria-label="Close"
            onClick={onClose}
            className="grid size-11 shrink-0 place-items-center rounded-full text-text-400 focus-visible:outline-2 focus-visible:outline-current"
          >
            <CloseIcon size={22} />
          </button>
        </div>
        <div
          className="flex min-h-0 flex-1 flex-col gap-4"
          dangerouslySetInnerHTML={{ __html: railHtml }}
        />
      </div>
    </div>
  );
}
