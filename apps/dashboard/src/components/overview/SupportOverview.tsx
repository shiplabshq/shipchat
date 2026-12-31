"use client";

import { useState } from "react";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageContainer } from "@/components/ui/PageContainer";
import { useAuth } from "@/context/AuthContext";
import { CHART_TOOLTIP_STYLE } from "@/lib/chart-theme";
import { Hugeicon } from "./hugeicons";
import type { SupportOverview as Data } from "@/lib/server/local-overview";

const CARD = "bg-card rounded-2xl border border-border/50";
const RANGES = [7, 14, 30] as const;
const STARTED = "var(--info-solid)";
const RESOLVED = "var(--success-solid)";

const dayLabel = (date: string) =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString("en", { month: "short", day: "numeric", timeZone: "UTC" });
const duration = (seconds: number) =>
  seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`;

function Bars({ title, rows }: { title: string; rows: { name: string; visitors: number }[] }) {
  const total = rows.reduce((sum, row) => sum + row.visitors, 0);
  const max = Math.max(...rows.map((row) => row.visitors), 1);
  return (
    <section className={`${CARD} p-5`}>
      <h2 className="text-[15px] font-semibold text-foreground">{title}</h2>
      <ul className="mt-4 space-y-3.5">
        {rows.map((row) => (
          <li key={row.name}>
            <div className="flex justify-between text-sm">
              <span className="text-foreground">{row.name}</span>
              <span className="tabular-nums text-muted-foreground">
                {row.visitors} · {total ? Math.round((row.visitors / total) * 100) : 0}%
              </span>
            </div>
            <div className="mt-1.5 h-1.5 rounded-full bg-muted">
              <div className="h-full rounded-full" style={{ width: `${(row.visitors / max) * 100}%`, background: STARTED }} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

export default function SupportOverview({ data }: { data: Data }) {
  const { user } = useAuth();
  const [range, setRange] = useState<(typeof RANGES)[number]>(30);
  const days = data.days.slice(-range);
  const started = days.reduce((sum, day) => sum + day.started, 0);
  const resolved = days.reduce((sum, day) => sum + day.resolved, 0);
  const firstName = user?.name?.split(" ")[0];

  const stats = [
    { label: "Conversations", value: started, icon: "conversations", tone: "bg-info-bg text-info" },
    { label: "Resolved", value: resolved, icon: "resolved", tone: "bg-success-bg text-success" },
    { label: "Still open", value: started - resolved, icon: "open", tone: "bg-warning-bg text-warning" },
    { label: "First reply", value: duration(data.firstReplySeconds), icon: "firstReply", tone: "bg-neutral-bg text-neutral" },
  ] as const;

  return (
    <PageContainer>
      <header className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-medium text-foreground/80">{firstName ? `Welcome, ${firstName}` : "Welcome"}</h1>
          <p className="mt-1 text-sm text-muted-foreground">Who needs a reply, and how support is going.</p>
        </div>
        <div role="group" aria-label="Date range" className="flex rounded-xl border border-border/50 bg-card p-1">
          {RANGES.map((option) => (
            <button key={option} type="button" aria-pressed={range === option} onClick={() => setRange(option)}
              className={`rounded-lg px-3 py-1.5 text-sm ${range === option ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"}`}>
              {option} days
            </button>
          ))}
        </div>
      </header>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map((stat) => (
          <div key={stat.label} className={`${CARD} p-4`}>
            <span className={`flex size-9 items-center justify-center rounded-xl ${stat.tone}`}>
              <Hugeicon name={stat.icon} className="size-5" />
            </span>
            <p className="mt-3 text-2xl font-semibold text-foreground">{stat.value}</p>
            <p className="text-sm text-muted-foreground">{stat.label}</p>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section className={`${CARD} min-w-0 p-5`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold text-foreground">Conversations by day</h2>
            <div className="flex gap-4 text-xs text-muted-foreground">
              {[["Started", STARTED], ["Resolved", RESOLVED]].map(([label, color]) => (
                <span key={label} className="flex items-center gap-1.5">
                  <span className="h-0.5 w-3.5 rounded-full" style={{ background: color }} />{label}
                </span>
              ))}
            </div>
          </div>
          <div className="mt-4 h-64" role="img" aria-label={`${started} conversations started and ${resolved} resolved in the last ${range} days`}>
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={days} margin={{ top: 6, right: 6, bottom: 0, left: -22 }}>
                <CartesianGrid vertical={false} stroke="var(--border)" />
                <XAxis dataKey="date" tickFormatter={dayLabel} minTickGap={36} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
                <YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fontSize: 12, fill: "var(--muted-foreground)" }} />
                <Tooltip contentStyle={CHART_TOOLTIP_STYLE} labelFormatter={(date) => dayLabel(String(date))} />
                <Area name="Started" dataKey="started" type="linear" stroke={STARTED} strokeWidth={2} fill={STARTED} fillOpacity={0.1} isAnimationActive={false} />
                <Area name="Resolved" dataKey="resolved" type="linear" stroke={RESOLVED} strokeWidth={2} fill="none" isAnimationActive={false} />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </section>

        <section className={CARD}>
          <div className="flex items-center justify-between border-b border-border/50 px-5 py-4">
            <h2 className="text-[15px] font-semibold text-foreground">Waiting for a reply</h2>
            <span className="rounded-full bg-warning-bg px-2 py-0.5 text-xs font-medium text-warning">{data.waiting.length}</span>
          </div>
          <ul className="divide-y divide-border/50">
            {data.waiting.map((chat) => (
              <li key={chat.id} className="px-5 py-3">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="truncate font-medium text-foreground">{chat.name}</span>
                  <span className="shrink-0 tabular-nums text-muted-foreground">{chat.waited}</span>
                </div>
                <p className="mt-0.5 truncate text-sm text-muted-foreground">{chat.message}</p>
                <p className="mt-0.5 text-xs text-muted-foreground">{chat.channel}</p>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="mt-4 grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        <Bars title="Visitors by country" rows={data.countries} />
        <Bars title="Visitors by device" rows={data.devices} />
        <section className={`${CARD} p-5`}>
          <h2 className="text-[15px] font-semibold text-foreground">Today</h2>
          <dl className="mt-3 divide-y divide-border/50 text-sm">
            {[...data.today, { label: "All contacts", value: data.contacts }, { label: "Answered by AI", value: `${data.handledByAi}%` }].map((row) => (
              <div key={row.label} className="flex justify-between py-2.5">
                <dt className="text-muted-foreground">{row.label}</dt>
                <dd className="font-medium tabular-nums text-foreground">{row.value}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </PageContainer>
  );
}
