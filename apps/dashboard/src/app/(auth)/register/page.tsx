import { redirect } from "next/navigation";

/**
 * TruHuddle puts login + create-account on the same auth page.
 * Keep /register as a stable URL that opens the shared signup mode.
 */
export default async function RegisterPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const params = await searchParams;
  const q = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (typeof value === "string") q.set(key, value);
    else if (Array.isArray(value) && value[0]) q.set(key, value[0]);
  }
  q.set("mode", "signup");
  redirect(`/login?${q.toString()}`);
}
