import { TruHuddleSandboxClient } from "@/components/truhuddle/sandbox/sandbox-client";
import { TRUHUDDLE_WORKSPACE_HTML } from "@/components/truhuddle/sandbox/workspace-markup";

export default function WorkspacePage() {
  return <TruHuddleSandboxClient html={TRUHUDDLE_WORKSPACE_HTML} />;
}
