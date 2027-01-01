import "server-only";

/**
 * ShipChat change: with DASHBOARD_NO_API=true in development, auth + dashboard
 * pages use the in-process stub in lib/server/local-api.ts instead of a real API.
 * Remove the flag from .env once an API is available.
 */
export const NO_API =
  process.env.NODE_ENV !== "production" && process.env.DASHBOARD_NO_API === "true";

/** Static deploy/auth mode used while DASHBOARD_NO_API is on — no /health/env fetch. */
export const NO_API_DEPLOYMENT_INFO = {
  selfHosted: true,
  deployMode: "docker",
  authMode: "local" as const,
  authProviders: [
    { id: "google" as const, kind: "social" as const },
    { id: "discord" as const, kind: "social" as const },
    { id: "github" as const, kind: "social" as const },
  ],
  cloudAuthUrl: "",
  cloudApiUrl: "",
};
