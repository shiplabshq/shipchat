"use client";

import { TruHuddleSandboxClient } from "@/components/truhuddle/sandbox/sandbox-client";
import { TRUHUDDLE_SETTINGS_HTML } from "@/components/truhuddle/sandbox/settings-markup";

export default function SettingsPage() {
  return <TruHuddleSandboxClient html={TRUHUDDLE_SETTINGS_HTML} />;
}
