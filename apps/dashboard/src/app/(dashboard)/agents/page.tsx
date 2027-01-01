"use client";

import { TruHuddleSandboxClient } from "@/components/truhuddle/sandbox/sandbox-client";
import { TRUHUDDLE_AGENTS_HTML } from "@/components/truhuddle/sandbox/agents-markup";

export default function AgentsPage() {
  return <TruHuddleSandboxClient html={TRUHUDDLE_AGENTS_HTML} />;
}
