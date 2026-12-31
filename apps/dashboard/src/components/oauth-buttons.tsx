"use client";

import { reportCaughtError as observeCaughtError } from "@repo/core/diagnostics";
import { Icon as UiIcon } from "@repo/ui/icons";

import { useState } from "react";
import { signIn } from "@/lib/auth-client";
import { isAbortError } from "@/lib/api";
import { useToast } from "@/components/toast";
import { useI18n } from "@/components/i18n-provider";
import { Button } from "@/components/ui/button";
import { Loader } from "@/components/ui/button-with-loader";
import {
  renderableOAuthProviders,
  renderableOidcProvider,
  type AdvertisedAuthProvider,
  type RenderableOAuthProviderId,
} from "@/lib/auth-providers";

const PROVIDER_NAMES: Record<RenderableOAuthProviderId, string> = {
  github: "GitHub",
  google: "Google",
  discord: "Discord",
  twitter: "X",
};

/** Brand logos are files in public/provider-logos. */
function ProviderLogo({ provider }: { provider: RenderableOAuthProviderId }) {
  if (provider === "google") return <img src="/provider-logos/google.svg" alt="" className="size-6" />;
  if (provider === "discord") return <img src="/provider-logos/discord-icon.svg" alt="" className="size-6" />;
  // Black logos: a mask turns them white in dark mode so they stay visible.
  const file = provider === "github" ? "github" : "x";
  return (
    <span aria-hidden="true" className="size-6 bg-black dark:bg-white"
      style={{ mask: `url(/provider-logos/${file}.svg) center / contain no-repeat` }} />
  );
}

const ROUND_BUTTON = "size-12 rounded-full border border-border p-0 hover:bg-foreground/[0.04]";

/**
 * Shared OAuth buttons, rendered from the provider list the SERVER advertises
 * (GET /health/env → `authProviders`, plumbed through the auth layout's
 * context). Renders nothing at all — no divider either — when the list is
 * empty, so callers can mount this unconditionally instead of guessing from
 * `selfHosted` which providers exist.
 *
 * Pass callbackURL to override the default post-OAuth redirect.
 */
export function OAuthButtons({
  providers,
  callbackURL = "/",
  showDivider = true,
}: {
  providers: readonly AdvertisedAuthProvider[] | undefined;
  callbackURL?: string;
  showDivider?: boolean;
}) {
  const { toast } = useToast();
  const { t } = useI18n();
  const [loading, setLoading] = useState<RenderableOAuthProviderId | "oidc" | null>(null);

  const visible = renderableOAuthProviders(providers);
  const oidc = renderableOidcProvider(providers);

  async function handleOAuth(provider: RenderableOAuthProviderId | "oidc") {
    setLoading(provider);
    try {
      // Resolve callbackURL against the DASHBOARD origin. Better Auth resolves
      // a relative callback against its baseURL — the API host — so in
      // split-origin SaaS (app.* vs api.*) a bare "/" dead-ends on the API
      // subdomain after the OAuth callback instead of returning to the app.
      const appOrigin = window.location.origin;
      const cb = new URL(callbackURL, appOrigin).toString();
      const errorCb = new URL("/login", appOrigin).toString();
      // better-auth resolves sign-in errors into `{ error }` rather than
      // throwing, so inspecting the return value is what actually surfaces a
      // misconfigured/failed provider — the try/catch only covers thrown
      // network/abort errors. Without this the spinner spun forever.
      const { error } = await signIn.social({
        provider,
        callbackURL: cb,
        newUserCallbackURL: cb,
        errorCallbackURL: errorCb,
      });
      if (error) {
        toast("error", error.message ?? t.auth.errors.oauthFailed);
        setLoading(null);
      }
      // Success → better-auth redirects the browser; keep the spinner until the
      // navigation happens rather than flashing the button back.
    } catch (err) {
      observeCaughtError(err, "dashboard/components/oauth-buttons");
      const msg = isAbortError(err)
        ? t.auth.errors.serverUnreachable
        : t.auth.errors.oauthFailed;
      toast("error", msg);
      setLoading(null);
    }
  }

  // Nothing configured server-side → no divider, no buttons. This is what makes
  // the callers' unconditional `<OAuthButtons providers={…} />` safe.
  if (visible.length === 0 && !oidc) return null;

  // Every shipped locale's GitHub label contains the literal "GitHub", so the
  // OIDC button reuses that sentence with the IdP display name in its place.
  const oidcLabel = oidc
    ? t.auth.oauth.github.includes("GitHub")
      ? t.auth.oauth.github.replace("GitHub", oidc.name)
      : `Continue with ${oidc.name}`
    : null;

  return (
    <>
      {/* Divider */}
      {showDivider && <div className="my-6 flex items-center gap-3">
        <div className="h-px flex-1 bg-border" />
        <span className="select-none text-xs text-muted-foreground">{t.auth.oauth.or}</span>
        <div className="h-px flex-1 bg-border" />
      </div>}

      {/* OAuth buttons */}
      <div className={`flex justify-center gap-4 ${showDivider ? "" : "mt-4"}`}>
        {visible.map((provider) => (
          <Button
            key={provider}
            variant="ghost"
            disabled={loading !== null}
            aria-busy={loading === provider}
            onClick={() => handleOAuth(provider)}
            aria-label={t.auth.oauth.github.replace("GitHub", PROVIDER_NAMES[provider])}
            className={ROUND_BUTTON}
          >
            {loading === provider ? <Loader /> : <ProviderLogo provider={provider} />}
          </Button>
        ))}
        {oidc && (
          <Button
            key="oidc"
            variant="ghost"
            disabled={loading !== null}
            aria-busy={loading === "oidc"}
            onClick={() => handleOAuth("oidc")}
            aria-label={oidcLabel ?? undefined}
            className={ROUND_BUTTON}
          >
            {loading === "oidc" ? <Loader /> : <UiIcon name="key" size={22} />}
          </Button>
        )}
      </div>
    </>
  );
}
