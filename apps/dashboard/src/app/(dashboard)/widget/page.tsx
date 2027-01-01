"use client";

import { TruHuddleSandboxClient } from "@/components/truhuddle/sandbox/sandbox-client";
import { TRUHUDDLE_WIDGET_SETTINGS_HTML } from "@/components/truhuddle/sandbox/widget-settings-markup";

export default function WidgetSettingsPage() {
  return <TruHuddleSandboxClient html={TRUHUDDLE_WIDGET_SETTINGS_HTML} />;
}
