import { redirect } from "next/navigation";

/** Keep /login working — auth lives at /auth. */
export default async function LoginRedirectPage({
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
  const query = q.toString();
  redirect(query ? `/auth?${query}` : "/auth");
}
