"use client";

import { useState } from "react";
import { useInbox } from "@/components/support/inbox-context";
import { PageContainer } from "@/components/ui/PageContainer";

export default function ContactsPage() {
  const { conversations } = useInbox();
  const [query, setQuery] = useState("");
  const found = conversations.filter((c) => `${c.name} ${c.email}`.toLowerCase().includes(query.trim().toLowerCase()));
  return (
    <PageContainer>
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-medium text-foreground/80">Contacts</h1>
        <input value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Search contacts" placeholder="Search name or email" className="w-full rounded-xl border border-border/50 bg-card px-4 py-2 text-sm text-foreground outline-none focus-visible:outline-2 focus-visible:outline-ring sm:w-64" />
      </div>
      <ul className="divide-y divide-border/50 rounded-2xl border border-border/50 bg-card">
        {found.map((c) => (
          <li key={c.id} className="flex items-center gap-3 px-5 py-3.5">
            <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-semibold text-foreground">{c.name[0]}</span>
            <span className="min-w-0 flex-1"><span className="block truncate text-sm font-medium text-foreground">{c.name}</span><span className="block truncate text-sm text-muted-foreground">{c.email}</span></span>
            <span className="shrink-0 text-xs text-muted-foreground">{c.channel}</span>
          </li>
        ))}
        {found.length === 0 && <li className="p-5 text-sm text-muted-foreground">{query ? "No contact matches that search." : "No contacts yet."}</li>}
      </ul>
    </PageContainer>
  );
}
