"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Hugeicon, type HugeiconName } from "@/components/overview/hugeicons";
import { useTheme } from "@/components/theme-provider";
import { UserAvatar } from "@/components/ui/UserAvatar";
import { useAuth } from "@/context/AuthContext";
import { useSidebarCollapse } from "@/hooks/useSidebarCollapse";
import { useInbox } from "./inbox-context";

const PAGES: { href: string; label: string; icon: HugeiconName }[] = [
  { href: "/", label: "Overview", icon: "overview" },
  { href: "/inbox", label: "Inbox", icon: "inbox" },
  { href: "/contacts", label: "Contacts", icon: "contacts" },
  { href: "/workspace", label: "Workspace", icon: "workspace" },
];
const SEARCHABLE = [...PAGES, { href: "/settings", label: "Settings", icon: "settings" as const }];

function PageSearch({ onClose }: { onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const router = useRouter();
  const [query, setQuery] = useState("");
  const found = SEARCHABLE.filter((page) => page.label.toLowerCase().includes(query.trim().toLowerCase()));
  const open = (href: string) => { router.push(href); onClose(); };
  useEffect(() => { dialog.current?.showModal(); }, []);
  return (
    <dialog ref={dialog} onClose={onClose} aria-label="Search pages"
      onClick={(event) => { if (event.target === dialog.current) onClose(); }}
      className="mx-auto mt-24 w-[min(92vw,420px)] rounded-2xl border border-border bg-popover p-2 text-foreground shadow-xl backdrop:bg-black/40">
      <form onSubmit={(event) => { event.preventDefault(); if (found[0]) open(found[0].href); }}>
        <input autoFocus value={query} onChange={(event) => setQuery(event.target.value)} aria-label="Search pages" placeholder="Search pages"
          className="w-full rounded-xl bg-muted px-3 py-2.5 text-sm outline-none" />
      </form>
      <ul className="mt-2">
        {found.map((page) => (
          <li key={page.href}>
            <button type="button" onClick={() => open(page.href)} className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-sm hover:bg-muted">
              <Hugeicon name={page.icon} className="size-5 text-muted-foreground" />{page.label}
            </button>
          </li>
        ))}
        {found.length === 0 && <li className="px-3 py-2.5 text-sm text-muted-foreground">No page with that name</li>}
      </ul>
    </dialog>
  );
}

export function SupportSidebar({ mobileOpen = false, onCloseMobile }: { mobileOpen?: boolean; onCloseMobile?: () => void }) {
  const pathname = usePathname();
  const { user, logout } = useAuth();
  const { resolvedTheme, toggle } = useTheme();
  const { unread, muted, toggleMuted } = useInbox();
  const { collapsed: narrow, toggleCollapsed } = useSidebarCollapse(null, false);
  const [searching, setSearching] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const collapsed = narrow && !mobileOpen;
  const name = user?.name || user?.email?.split("@")[0] || "You";
  const row = `flex w-full items-center gap-3 rounded-xl py-2 text-sm transition-colors focus-visible:outline-2 focus-visible:outline-ring ${collapsed ? "justify-center px-0" : "px-3"}`;
  const quiet = "text-neutral-600 hover:bg-neutral-200/70 hover:text-black dark:text-neutral-400 dark:hover:bg-neutral-900 dark:hover:text-white";

  const signOut = async () => {
    setLeaving(true);
    try { await logout(); } finally { setLeaving(false); }
  };
  const tools: { label: string; icon: HugeiconName; onClick: () => void; pressed?: boolean; controls?: boolean }[] = [
    { label: resolvedTheme === "dark" ? "Light mode" : "Dark mode", icon: resolvedTheme === "dark" ? "sun" : "moon", onClick: toggle },
    mobileOpen
      ? { label: "Close menu", icon: "sidebar", onClick: () => onCloseMobile?.(), controls: true }
      : { label: collapsed ? "Expand menu" : "Collapse menu", icon: "sidebar", onClick: toggleCollapsed, controls: true },
    { label: muted ? "Turn sounds on" : "Turn sounds off", icon: muted ? "soundOff" : "soundOn", onClick: toggleMuted },
    { label: "Search", icon: "search", onClick: () => setSearching(true) },
  ];

  return (
    <aside id="dashboard-sidebar" className={`flex h-full shrink-0 flex-col bg-neutral-100 p-3 dark:bg-black transition-[width] duration-200 ${collapsed ? "w-[68px]" : "w-60"}`}>
      <Link href="/workspace" title={collapsed ? `${name}'s workspace` : undefined} className={`${row} mb-4 hover:bg-neutral-200/70 dark:hover:bg-neutral-900`}>
        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold uppercase text-primary-foreground">{name[0]}</span>
        {!collapsed && (
          <span className="min-w-0">
            <span className="block truncate font-medium text-foreground">{name}&apos;s workspace</span>
            <span className="block text-xs text-muted-foreground">Owner</span>
          </span>
        )}
      </Link>

      <nav aria-label="Main" className="min-h-0 flex-1 space-y-1 overflow-y-auto">
        {PAGES.map((page) => {
          const active = page.href === "/" ? pathname === "/" : pathname.startsWith(page.href);
          const badge = page.href === "/inbox" ? unread : 0;
          return (
            <Link key={page.href} href={page.href} aria-current={active ? "page" : undefined} title={collapsed ? page.label : undefined}
              aria-label={badge ? `${page.label}, ${badge} unread` : page.label} className={`${row} ${active ? "bg-neutral-200 font-medium text-black dark:bg-neutral-800 dark:text-white" : quiet}`}>
              <span className="relative">
                <Hugeicon name={page.icon} className="size-5" />
                {badge > 0 && <span className="absolute -end-2 -top-1.5 min-w-4 rounded-full bg-danger-solid px-1 text-center text-[10px] font-semibold leading-4 text-white">{badge}</span>}
              </span>
              {!collapsed && page.label}
            </Link>
          );
        })}
      </nav>

      <div className="mt-3 space-y-0.5 border-t border-neutral-200 pt-3 dark:border-neutral-800">
        {tools.map((tool) => (
          <button key={tool.icon} type="button" onClick={tool.onClick} aria-label={tool.label} title={collapsed ? tool.label : undefined}
            aria-controls={tool.controls ? "dashboard-sidebar" : undefined} aria-expanded={tool.controls ? !collapsed : undefined} className={`${row} ${quiet}`}>
            <Hugeicon name={tool.icon} className="size-5 shrink-0" />{!collapsed && tool.label}
          </button>
        ))}
        <Link href="/settings" title={collapsed ? "Your account" : undefined} aria-label="Your account" className={`${row} ${quiet}`}>
          <UserAvatar image={user?.image} name={name} className="size-6 text-[11px]" />{!collapsed && "Your account"}
        </Link>
        <button type="button" onClick={signOut} disabled={leaving} aria-label="Log out" title={collapsed ? "Log out" : undefined} className={`${row} ${quiet} disabled:opacity-50`}>
          <Hugeicon name="logout" className="size-5 shrink-0" />{!collapsed && "Log out"}
        </button>
      </div>
      {searching && <PageSearch onClose={() => setSearching(false)} />}
    </aside>
  );
}
