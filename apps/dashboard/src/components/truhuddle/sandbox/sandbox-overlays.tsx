"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import { useInbox } from "@/components/support/inbox-context";

const SEARCH_ITEMS = [
  { id: "overview", href: "/", label: "Overview", hint: "Support dashboard" },
  { id: "inbox", href: "/inbox", label: "Inbox", hint: "Customer conversations" },
  { id: "contacts", href: "/contacts", label: "Contacts", hint: "People you support" },
  { id: "workspace", href: "/workspace", label: "Workspace", hint: "Team and settings" },
  { id: "members", href: "/members", label: "Team", hint: "Who can answer customers" },
  { id: "settings", href: "/settings", label: "Settings", hint: "Account preferences" },
  { id: "billing", href: "/billing", label: "Billing", hint: "Plan and invoices" },
] as const;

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

export type SandboxOverlay = "search" | "notifications" | "assistant" | null;

type Props = {
  open: SandboxOverlay;
  onClose: () => void;
};

export function TruHuddleSandboxOverlays({ open, onClose }: Props) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted || !open) return null;
  return createPortal(
    open === "search" ? (
      <SearchOverlay onClose={onClose} />
    ) : open === "notifications" ? (
      <NotificationsOverlay onClose={onClose} />
    ) : (
      <AssistantOverlay onClose={onClose} />
    ),
    document.body,
  );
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
    <div className="md-search-overlay fixed inset-0 z-[150] flex items-start justify-center px-4 pt-[12dvh] pb-4">
      <button type="button" tabIndex={-1} aria-label="Close search" onClick={onClose} className="absolute inset-0 bg-black/35" />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={label}
        className="md-search-panel relative flex max-h-[72dvh] w-full min-w-0 max-w-2xl flex-col overflow-hidden rounded-[28px] bg-surface-container-high text-foreground"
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
        <div className="md-search-results md-lined-list min-h-0 space-y-1 overflow-y-auto overscroll-contain p-3">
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
  const titleId = useId();
  useEscape(onClose);

  const notes = conversations
    .filter((c) => c.unread > 0)
    .map((c) => ({
      id: c.id,
      title: c.name,
      message: c.messages.at(-1)?.text || "New message",
      href: "/inbox",
    }));

  return (
    <div className="pointer-events-auto fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="md-popup md-dialog-panel relative flex max-h-[80vh] w-full max-w-sm flex-col overflow-hidden rounded-[28px] bg-surface-container-high"
      >
        <div className="flex shrink-0 items-center justify-between p-5">
          <h3 id={titleId} className="text-lg tracking-tight text-foreground">
            Notifications
          </h3>
          <button type="button" aria-label="Close" onClick={onClose} className="text-text-400 outline-none transition-colors hover:text-foreground">
            <CloseIcon size={18} />
          </button>
        </div>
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
      </div>
    </div>
  );
}

function AssistantOverlay({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const [prompt, setPrompt] = useState("");
  useEscape(onClose);

  return (
    <div className="pointer-events-auto fixed inset-0 z-[120] flex items-center justify-center p-4">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} aria-hidden="true" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="md-popup md-dialog-panel relative flex max-h-[80vh] w-full max-w-md flex-col overflow-hidden rounded-[28px] bg-surface-container-high"
      >
        <div className="flex shrink-0 items-center justify-between p-5">
          <h3 id={titleId} className="text-lg tracking-tight text-foreground">
            Workspace assistant
          </h3>
          <button type="button" aria-label="Close" onClick={onClose} className="text-text-400 outline-none transition-colors hover:text-foreground">
            <CloseIcon size={18} />
          </button>
        </div>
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
      </div>
    </div>
  );
}
