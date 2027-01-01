import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { renderToStaticMarkup } from "react-dom/server";
import { I18nProvider } from "@/components/i18n-provider";
import { AuthProviders } from "./providers";
import AuthPage from "./auth/page";
import ForgotPasswordPage from "./forgot-password/page";
import ResetPasswordPage from "./reset-password/page";

const h = vi.hoisted(() => ({ query: "", redirectTo: "" as string | null }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), replace: vi.fn() }),
  useSearchParams: () => new URLSearchParams(h.query),
  redirect: (to: string) => {
    h.redirectTo = to;
    throw new Error(`NEXT_REDIRECT:${to}`);
  },
}));
beforeEach(() => {
  h.query = "";
  h.redirectTo = null;
});
vi.mock("@/components/auth-shell", () => ({ AuthShell: ({ children }: { children: ReactNode }) => children }));
vi.mock("@/components/truhuddle/sandbox/auth-client", () => ({
  TruHuddleAuthClient: () => <div data-testid="truhuddle-auth">TruHuddle Auth</div>,
}));

function render(Page: typeof AuthPage, selfHosted: boolean, authMode: "local" | "none" | "cloud" = "local") {
  return renderToStaticMarkup(
    <I18nProvider>
      <AuthProviders selfHosted={selfHosted} authMode={authMode} cloudAuthUrl="https://app.openship.io"
        authProviders={[
          { id: "github", kind: "social" },
          { id: "oidc", kind: "oidc", name: "Authentik" },
        ]}>
        <Page />
      </AuthProviders>
    </I18nProvider>,
  );
}

describe("auth pages use the advertised login providers", () => {
  it.each([ForgotPasswordPage, ResetPasswordPage])("retains the app in auth navigation", Page => {
    const destination = "/apps/new/minio";
    h.query = new URLSearchParams({ returnTo: destination }).toString();
    const html = render(Page, false);
    expect(html).toContain(`returnTo=${encodeURIComponent(destination)}`);
    expect(html).not.toContain('href="/auth"');
  });

  it("routes /register into the shared auth page", async () => {
    const RegisterPage = (await import("./register/page")).default;
    await expect(
      RegisterPage({ searchParams: Promise.resolve({ returnTo: "/apps/new/minio" }) }),
    ).rejects.toThrow(/NEXT_REDIRECT/);
    expect(h.redirectTo).toBe("/auth?returnTo=%2Fapps%2Fnew%2Fminio&mode=signup");
  });

  it("routes /login into /auth", async () => {
    const LoginRedirect = (await import("./login/page")).default;
    await expect(
      LoginRedirect({ searchParams: Promise.resolve({ returnTo: "/apps/new/minio", mode: "signup" }) }),
    ).rejects.toThrow(/NEXT_REDIRECT/);
    expect(h.redirectTo).toBe("/auth?returnTo=%2Fapps%2Fnew%2Fminio&mode=signup");
  });

  it.each(["none", "cloud"] as const)("keeps the existing %s login flow", mode => {
    const html = render(AuthPage, true, mode);
    expect(html).not.toContain("Continue with GitHub");
    expect(html).not.toContain("Continue with Authentik");
    expect(html).not.toContain("Continue with Google");
  });

  it("renders local TruHuddle auth on /auth", () => {
    const html = render(AuthPage, true, "local");
    expect(html).toContain("TruHuddle Auth");
  });
});
