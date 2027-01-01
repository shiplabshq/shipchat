"use client";

import { reportCaughtError as observeCaughtError } from "@repo/core/diagnostics";
import { Icon as UiIcon } from "@repo/ui/icons";

import { Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { signUp } from "@/lib/auth-client";
import { signUpNext } from "./signup-next";
import { useToast } from "@/components/toast";
import { useI18n } from "@/components/i18n-provider";
import { AuthShell } from "@/components/auth-shell";
import { isNetworkError } from "@/lib/api";
import { getPostAuthRedirect } from "@/lib/cloud-auth";
import {
  TruHuddleSignupClient,
  type TruHuddleSignupValues,
} from "@/components/truhuddle/sandbox/signup-client";

export default function RegisterPage() {
  return (
    <Suspense fallback={
      <AuthShell footer>
        <div className="flex justify-center py-8"><UiIcon name="spinner" className="size-6 animate-spin text-muted-foreground" /></div>
      </AuthShell>
    }>
      <RegisterPageInner />
    </Suspense>
  );
}

function RegisterPageInner() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { toast } = useToast();
  const { t } = useI18n();
  const [error, setError] = useState<string | null>(null);

  const postLoginUrl = getPostAuthRedirect(searchParams);

  async function handleSubmit(values: TruHuddleSignupValues) {
    setError(null);
    try {
      const result = await signUp.email({
        name: values.name,
        email: values.email,
        password: values.password,
      });
      const next = signUpNext(result, { email: values.email, postLoginUrl, authParams: searchParams });
      if (next.kind === "error") {
        const message = next.message ?? t.auth.errors.createFailed;
        setError(message);
        toast("error", message);
        return;
      }
      if (next.kind === "verify") {
        router.push(next.href);
        return;
      }
      // Full navigation so the freshly Set-Cookie session is visible to SSR layouts.
      window.location.href = next.href;
    } catch (err) {
      observeCaughtError(err, "dashboard/app/(auth)/register/page");
      const message = isNetworkError(err)
        ? t.auth.errors.serverUnreachable
        : t.auth.errors.generic;
      setError(message);
      toast("error", message);
    }
  }

  /* Local / NO_API mode: exact TruHuddle signup markup (same system as /login). */
  return <TruHuddleSignupClient onSubmit={handleSubmit} error={error} />;
}
