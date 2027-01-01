import "server-only";

/**
 * ShipChat: there is no separate API process yet (it will live at the repo
 * root later). Auth + dashboard use the in-process stub in local-api.ts.
 *
 * Default ON. Set DASHBOARD_NO_API=false once the real API is running.
 */
export const NO_API = process.env.DASHBOARD_NO_API !== "false";

/** Static deploy/auth mode used while NO_API is on — no /health/env fetch. */
export const NO_API_DEPLOYMENT_INFO = {
  selfHosted: true,
  deployMode: "docker",
  authMode: "local" as const,
  // Password auth only until the real API exists — hide social buttons.
  authProviders: [] as { id: string; kind: string; name?: string }[],
  cloudAuthUrl: "",
  cloudApiUrl: "",
};
