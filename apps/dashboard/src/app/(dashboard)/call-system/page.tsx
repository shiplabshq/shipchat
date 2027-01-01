"use client";

import { TruHuddleSandboxClient } from "@/components/truhuddle/sandbox/sandbox-client";
import { TRUHUDDLE_CALL_SYSTEM_HTML } from "@/components/truhuddle/sandbox/call-system-markup";

export default function CallSystemPage() {
  return <TruHuddleSandboxClient html={TRUHUDDLE_CALL_SYSTEM_HTML} />;
}
