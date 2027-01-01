"use client";

import { TruHuddleSandboxClient } from "@/components/truhuddle/sandbox/sandbox-client";
import { TRUHUDDLE_DEVELOPER_HTML } from "@/components/truhuddle/sandbox/developer-markup";

export default function DeveloperPage() {
  return <TruHuddleSandboxClient html={TRUHUDDLE_DEVELOPER_HTML} />;
}
