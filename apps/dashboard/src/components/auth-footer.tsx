const WEB_URL = process.env.NEXT_PUBLIC_WEB_URL || "http://localhost:3000";
const LINKS = [
  { label: "Privacy", path: "/privacy" },
  { label: "Terms", path: "/terms" },
  { label: "Contact", path: "/contact" },
];

/** Footer for the login, sign-up and password pages. */
export function AuthFooter() {
  return (
    <footer className="mt-12 flex w-full max-w-[400px] flex-wrap items-center justify-between gap-x-6 gap-y-2 text-xs text-muted-foreground">
      <span>© {new Date().getFullYear()} ShipChat</span>
      <nav aria-label="Footer" className="flex gap-4">
        {LINKS.map((link) => (
          <a key={link.path} href={`${WEB_URL}${link.path}`} className="py-1 transition-colors hover:text-foreground">
            {link.label}
          </a>
        ))}
      </nav>
    </footer>
  );
}
