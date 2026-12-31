"use client";

import { TruHuddleSandboxClient } from "@/components/truhuddle/sandbox/sandbox-client";
import { TRUHUDDLE_CONTACTS_HTML } from "@/components/truhuddle/sandbox/contacts-markup";

export default function ContactsPage() {
  return <TruHuddleSandboxClient html={TRUHUDDLE_CONTACTS_HTML} />;
}
