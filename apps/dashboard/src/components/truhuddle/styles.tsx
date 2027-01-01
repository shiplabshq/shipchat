import { cookies } from "next/headers";

/** Stylesheets shared by TruHuddle auth + dashboard sandbox. */
export const TRUHUDDLE_STYLESHEETS = [
  "/styles/truhuddle/ui-guidelines.css",
  "/styles/truhuddle/base.css",
  "/styles/truhuddle/shell.css",
  "/styles/truhuddle/workspace.css",
  "/styles/truhuddle/fonts-shell.css",
] as const;

const THEME_KEY = "truhuddle-platform-theme";

/** SSR `<link>` tags so the md-rail paints with TruHuddle CSS on first load. */
export function TruHuddleStyles() {
  return (
    <>
      {TRUHUDDLE_STYLESHEETS.map((href) => (
        <link key={href} rel="stylesheet" href={href} />
      ))}
    </>
  );
}

/** Cookie-backed theme used by TruHuddle sheets (`data-platform-theme`). */
export async function readTruHuddleTheme(): Promise<"light" | "dark"> {
  const store = await cookies();
  return store.get(THEME_KEY)?.value === "dark" ? "dark" : "light";
}

/**
 * Runs before paint so rail tokens (`html[data-platform-theme=…] .md-rail`)
 * match the saved TruHuddle theme even if OpenShip ThemeScript disagrees.
 */
export function TruHuddleBootScript({ theme }: { theme: "light" | "dark" }) {
  const script = `(function(){try{var d=document.documentElement;d.setAttribute("data-design-system","truhuddle");d.setAttribute("data-platform-dark-enabled","true");var t=${JSON.stringify(theme)};try{var m=document.cookie.match(/(?:^|;\\s*)${THEME_KEY}=([^;]+)/);if(m)t=decodeURIComponent(m[1])==="dark"?"dark":"light";}catch(e){}d.setAttribute("data-platform-theme",t);d.style.colorScheme=t;d.classList.add("h-full","bg-canvas","font-sans");}catch(e){}})();`;
  return <script dangerouslySetInnerHTML={{ __html: script }} />;
}
