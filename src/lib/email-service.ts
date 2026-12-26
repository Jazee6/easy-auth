import { Resend } from "resend";
import * as React from "react";

import { AuthCodeEmail } from "../emails/auth-code-email";
import { htmlLang } from "./interface-language";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

export type AuthEmailPurpose = "email-verification" | "password-reset";

export interface AuthEmailMessage {
  purpose: AuthEmailPurpose;
  to: string;
  otp: string;
  expiresInMinutes?: number;
}

export type AuthEmailSender = (message: AuthEmailMessage) => Promise<void>;

export interface ResendEmailConfig {
  apiKey?: string;
  from?: string;
}

/** Follows the interface language of the request that asked for the email. */
export function getAuthEmailContent(message: AuthEmailMessage): {
  subject: string;
  react: React.ReactElement;
} {
  const isReset = message.purpose === "password-reset";
  const subject = isReset ? m.email_reset_subject() : m.email_verify_subject();

  return {
    subject,
    react: React.createElement(AuthCodeEmail, {
      lang: htmlLang[getLocale()],
      otp: message.otp,
      preview: `${subject}: ${message.otp}`,
      heading: isReset ? m.email_reset_heading() : m.email_verify_heading(),
      body: isReset ? m.email_reset_body() : m.email_verify_body(),
      validity: m.email_validity({ minutes: message.expiresInMinutes ?? 5 }),
      notice: m.email_ignore(),
    }),
  };
}

export function createResendEmailSender({ apiKey, from }: ResendEmailConfig): AuthEmailSender {
  if (!apiKey || !from) {
    throw new Error("RESEND_API_KEY and EMAIL_FROM must be configured");
  }

  const resend = new Resend(apiKey);

  return async (message) => {
    const content = getAuthEmailContent(message);
    const { error } = await resend.emails.send({
      from,
      to: message.to,
      ...content,
    });

    if (error) {
      throw new Error("Resend rejected authentication email delivery", { cause: error });
    }
  };
}

export async function deliverAuthEmail(
  message: AuthEmailMessage,
  sender: AuthEmailSender,
): Promise<void> {
  await sender(message);
}

export function scheduleBackgroundTask(
  task: Promise<unknown>,
  waitUntil: (task: Promise<unknown>) => void,
  onError: (error: unknown) => void = (error) => console.error("Background task failed", error),
): void {
  waitUntil(task.catch(onError));
}
