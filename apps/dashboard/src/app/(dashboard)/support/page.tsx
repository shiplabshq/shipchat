"use client";

import { TruHuddleSandboxClient } from "@/components/truhuddle/sandbox/sandbox-client";
import { TRUHUDDLE_SUPPORT_HTML } from "@/components/truhuddle/sandbox/support-markup";

export default function SupportPage() {
  return <TruHuddleSandboxClient html={TRUHUDDLE_SUPPORT_HTML} />;
}
