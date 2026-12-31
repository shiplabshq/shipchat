"use client";

import { TruHuddleSandboxClient } from "@/components/truhuddle/sandbox/sandbox-client";
import { TRUHUDDLE_INBOX_HTML } from "@/components/truhuddle/sandbox/inbox-markup";

export default function InboxPage() {
  return <TruHuddleSandboxClient html={TRUHUDDLE_INBOX_HTML} />;
}
