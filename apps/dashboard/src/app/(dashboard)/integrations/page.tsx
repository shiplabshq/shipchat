"use client";

import { TruHuddleSandboxClient } from "@/components/truhuddle/sandbox/sandbox-client";
import { TRUHUDDLE_INTEGRATIONS_HTML } from "@/components/truhuddle/sandbox/integrations-markup";

export default function IntegrationsPage() {
  return <TruHuddleSandboxClient html={TRUHUDDLE_INTEGRATIONS_HTML} />;
}
