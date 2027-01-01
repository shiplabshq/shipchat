"use client";

import { TruHuddleSandboxClient } from "@/components/truhuddle/sandbox/sandbox-client";
import { TRUHUDDLE_BILLING_HTML } from "@/components/truhuddle/sandbox/billing-markup";

export default function BillingPage() {
  return <TruHuddleSandboxClient html={TRUHUDDLE_BILLING_HTML} />;
}
