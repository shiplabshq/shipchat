import { expect, it } from "vitest";
import SupportPage from "./page";
import { TruHuddleSandboxClient } from "@/components/truhuddle/sandbox/sandbox-client";

it("renders the TruHuddle request features sandbox", () => {
  const page = SupportPage();
  expect(page.type).toBe(TruHuddleSandboxClient);
});
