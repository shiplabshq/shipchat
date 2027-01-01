"use client";

import { TruHuddleSandboxClient } from "@/components/truhuddle/sandbox/sandbox-client";
import { TRUHUDDLE_CLOUD_HTML } from "@/components/truhuddle/sandbox/cloud-markup";

export default function CloudFilesPage() {
  return <TruHuddleSandboxClient html={TRUHUDDLE_CLOUD_HTML} />;
}
