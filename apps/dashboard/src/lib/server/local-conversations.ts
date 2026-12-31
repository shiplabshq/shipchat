import "server-only";
import { NO_API } from "./session";
import type { Conversation } from "@/components/support/inbox-context";

const SAMPLE: Conversation[] = [
  { id: "1", name: "Tobi Adeyemi", email: "tobi@example.com", channel: "Website", waited: "2m", unread: 2, messages: [
    { from: "customer", text: "Hello, I ordered on Monday." }, { from: "customer", text: "My order says delivered but nothing came" }] },
  { id: "2", name: "Lena Fischer", email: "lena@example.com", channel: "Mobile app", waited: "6m", unread: 1, messages: [
    { from: "customer", text: "Can I move to the yearly plan mid-month?" }] },
  { id: "3", name: "Chidi Okafor", email: "chidi@example.com", channel: "Website", waited: "11m", unread: 1, messages: [
    { from: "customer", text: "I can't sign in." }, { from: "team", text: "Did you try resetting your password?" }, { from: "customer", text: "The reset code is not reaching my email" }] },
  { id: "4", name: "Priya Nair", email: "priya@example.com", channel: "Email", waited: "24m", unread: 1, messages: [
    { from: "customer", text: "Please send last month's invoice again" }] },
];

/** Placeholder conversations while there is no API; empty otherwise. */
export const getLocalConversations = (): Conversation[] => (NO_API ? SAMPLE : []);
