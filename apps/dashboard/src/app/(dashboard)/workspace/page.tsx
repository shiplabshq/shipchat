import Link from "next/link";
import { Hugeicon, type HugeiconName } from "@/components/overview/hugeicons";
import { PageContainer } from "@/components/ui/PageContainer";

const ITEMS: { href: string; icon: HugeiconName; title: string; text: string }[] = [
  { href: "/members", icon: "team", title: "Team", text: "Who can answer customers" },
  { href: "/contacts", icon: "contacts", title: "Contacts", text: "Everyone who has written to you" },
  { href: "/settings", icon: "settings", title: "Settings", text: "Your account and preferences" },
];

export default function WorkspacePage() {
  return (
    <PageContainer>
      <h1 className="mb-6 text-2xl font-medium text-foreground/80">Workspace</h1>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {ITEMS.map((item) => (
          <Link key={item.href} href={item.href} className="rounded-2xl border border-border/50 bg-card p-5 hover:border-border">
            <Hugeicon name={item.icon} className="size-6 text-foreground" />
            <h2 className="mt-4 text-[15px] font-semibold text-foreground">{item.title}</h2>
            <p className="mt-1 text-sm text-muted-foreground">{item.text}</p>
          </Link>
        ))}
      </div>
    </PageContainer>
  );
}
