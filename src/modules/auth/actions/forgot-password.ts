"use server";

import { headers } from "next/headers";
import { auth } from "@/lib/auth/server";
import { forgotPasswordSchema } from "../schemas/forgot-password";
import { resolveResetRedirectUrl } from "../services/reset-redirect";

export type ForgotPasswordActionState = {
  error?: string;
  fieldErrors?: Record<string, string[] | undefined>;
  success?: string;
};

async function buildResetRedirectUrl() {
  const requestHeaders = await headers();
  return resolveResetRedirectUrl({
    appUrl: process.env.APP_URL,
    publicAppUrl: process.env.NEXT_PUBLIC_APP_URL,
    forwardedHost: requestHeaders.get("x-forwarded-host"),
    host: requestHeaders.get("host"),
  });
}

export async function requestPasswordResetAction(
  _state: ForgotPasswordActionState,
  formData: FormData,
): Promise<ForgotPasswordActionState> {
  const parsed = forgotPasswordSchema.safeParse({
    email: formData.get("email"),
  });

  if (!parsed.success) {
    return { fieldErrors: parsed.error.flatten().fieldErrors };
  }

  const { error } = await auth.requestPasswordReset({
    email: parsed.data.email,
    redirectTo: await buildResetRedirectUrl(),
  });

  if (error) {
    // Never reveal whether the email is registered; the user receives a
    // neutral success state either way. Log only the infra error for
    // diagnosis (no personal data is printed).
    console.error("[forgot-password] requestPasswordReset failed:", error);
  }

  return { success: "Reset link sent." };
}