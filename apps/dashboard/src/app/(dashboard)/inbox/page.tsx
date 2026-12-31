"use client";

import { useState, type FormEvent } from "react";
import { Hugeicon } from "@/components/overview/hugeicons";
import { useInbox } from "@/components/support/inbox-context";
import { PageContainer } from "@/components/ui/PageContainer";

export default function InboxPage() {
  const { conversations, markRead, reply } = useInbox();
  const [openId, setOpenId] = useState<string | null>(null);
  const [draft, setDraft] = useState("");
  const chat = conversations.find((c) => c.id === openId);
  const open = (id: string) => { setOpenId(id); setDraft(""); markRead(id); };
  const send = (event: FormEvent) => {
    event.preventDefault();
    if (!chat || !draft.trim()) return;
    reply(chat.id, draft.trim());
    setDraft("");
  };

  return (
    <PageContainer>
      <h1 className="mb-6 text-2xl font-medium text-foreground/80">Inbox</h1>
      <div className="grid gap-4 md:grid-cols-[300px_minmax(0,1fr)]">
        <ul className={`divide-y divide-border/50 self-start overflow-hidden rounded-2xl border border-border/50 bg-card ${chat ? "hidden md:block" : ""}`}>
          {conversations.length === 0 && <li className="p-5 text-sm text-muted-foreground">No conversations yet.</li>}
          {conversations.map((c) => (
            <li key={c.id}>
              <button type="button" onClick={() => open(c.id)} aria-pressed={c.id === openId} className={`w-full px-4 py-3 text-start hover:bg-muted ${c.id === openId ? "bg-muted" : ""}`}>
                <span className="flex justify-between gap-2 text-sm">
                  <span className="truncate font-medium text-foreground">{c.name}</span>
                  <span className="shrink-0 text-muted-foreground">{c.waited}</span>
                </span>
                <span className="mt-0.5 flex items-center justify-between gap-2 text-sm text-muted-foreground">
                  <span className="truncate">{c.messages.at(-1)?.text}</span>
                  {c.unread > 0 && <span className="size-2 shrink-0 rounded-full bg-danger-solid" aria-label={`${c.unread} unread`} />}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {chat ? (
          <section className="flex min-h-[60vh] flex-col rounded-2xl border border-border/50 bg-card">
            <header className="border-b border-border/50 px-5 py-3">
              <button type="button" onClick={() => setOpenId(null)} className="mb-1 text-sm text-muted-foreground md:hidden">Back to all</button>
              <h2 className="font-semibold text-foreground">{chat.name}</h2>
              <p className="text-xs text-muted-foreground">{chat.channel} · {chat.email}</p>
            </header>
            <ol className="flex-1 space-y-3 p-5" aria-live="polite">
              {chat.messages.map((m, i) => (
                <li key={i} className={`w-fit max-w-[80%] whitespace-pre-wrap break-words rounded-2xl px-4 py-2 text-sm ${m.from === "team" ? "ms-auto bg-primary text-primary-foreground" : "bg-muted text-foreground"}`}>{m.text}</li>
              ))}
            </ol>
            <form onSubmit={send} className="flex gap-2 border-t border-border/50 p-3">
              <input value={draft} onChange={(e) => setDraft(e.target.value)} aria-label="Your reply" placeholder="Write a reply" className="min-w-0 flex-1 rounded-xl bg-muted px-4 py-2.5 text-sm text-foreground outline-none focus-visible:outline-2 focus-visible:outline-ring" />
              <button type="submit" disabled={!draft.trim()} aria-label="Send reply" className="flex size-10 items-center justify-center rounded-xl bg-primary text-primary-foreground disabled:opacity-40"><Hugeicon name="send" className="size-5" /></button>
            </form>
          </section>
        ) : (
          <p className="hidden items-center justify-center rounded-2xl border border-dashed border-border p-10 text-sm text-muted-foreground md:flex">Choose a conversation to read and reply.</p>
        )}
      </div>
    </PageContainer>
  );
}
