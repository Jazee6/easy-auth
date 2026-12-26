import * as React from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { CircleAlertIcon } from "lucide-react";

import { authClient, continuePendingOAuth } from "@/lib/auth-client";
import {
  composeAuthRequestHeaders,
  EMAIL_RESEND_COOLDOWN_SECONDS,
  getPostVerificationRedirect,
  normalizeEmail,
  translateAuthError,
  verifyEmailFormSchema,
} from "@/lib/auth-policy";
import { Button } from "@/components/ui/button";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { CodeInput } from "@/components/code-input";
import { FlowPage } from "@/components/flow-page";
import { RichMessage } from "@/components/rich-message";
import { Turnstile, type TurnstileRef } from "@/components/turnstile";
import { m } from "@/paraglide/messages";

export interface VerifyEmailFormProps {
  initialEmail?: string;
  /** Whether a code was just emailed; otherwise the visitor has to request one. */
  codeSent?: boolean;
}

export function VerifyEmailForm({ initialEmail = "", codeSent = false }: VerifyEmailFormProps) {
  const navigate = useNavigate();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [infoMessage, setInfoMessage] = React.useState<string | null>(null);
  const [isResending, setIsResending] = React.useState(false);
  const [hasSentCode, setHasSentCode] = React.useState(codeSent);
  const [resendCooldown, setResendCooldown] = React.useState(
    codeSent ? EMAIL_RESEND_COOLDOWN_SECONDS : 0,
  );
  const [turnstileToken, setTurnstileToken] = React.useState<string | null>(null);
  const turnstileRef = React.useRef<TurnstileRef>(null);

  const normalizedEmail = normalizeEmail(initialEmail);

  React.useEffect(() => {
    if (resendCooldown <= 0) return;

    const timeoutId = window.setTimeout(() => {
      setResendCooldown((current) => Math.max(current - 1, 0));
    }, 1000);

    return () => window.clearTimeout(timeoutId);
  }, [resendCooldown]);

  const resetCaptcha = () => {
    setTurnstileToken(null);
    turnstileRef.current?.reset();
  };

  const form = useForm({
    validators: {
      onSubmit: verifyEmailFormSchema,
    },
    defaultValues: {
      email: normalizedEmail,
      otp: "",
    },
    onSubmit: async ({ value }) => {
      setFormError(null);
      setInfoMessage(null);

      if (!normalizedEmail) {
        setFormError(m.verify_email_missing());
        return;
      }

      try {
        const res = await authClient.emailOtp.verifyEmail({
          email: normalizedEmail,
          otp: value.otp.trim(),
        });

        if (res.error) {
          setFormError(translateAuthError(res.error, "verify-email"));
          return;
        }
        if (res.data && "redirect" in res.data && res.data.redirect) return;

        if (!(await continuePendingOAuth({ created: true }))) {
          await navigate({ to: getPostVerificationRedirect() });
        }
      } catch {
        setFormError(translateAuthError(null, "verify-email"));
      }
    },
  });

  const handleResendOtp = async () => {
    setFormError(null);
    setInfoMessage(null);

    if (resendCooldown > 0) {
      setFormError(m.code_wait({ seconds: resendCooldown }));
      return;
    }

    if (!turnstileToken) {
      setFormError(m.security_check_required());
      return;
    }

    if (!normalizedEmail) {
      setFormError(m.verify_email_missing());
      return;
    }

    setIsResending(true);
    try {
      const res = await authClient.emailOtp.sendVerificationOtp({
        email: normalizedEmail,
        type: "email-verification",
        fetchOptions: {
          headers: composeAuthRequestHeaders("verification-otp-send", turnstileToken),
        },
      });

      resetCaptcha();

      if (res.error) {
        setFormError(translateAuthError(res.error, "resend-otp"));
        return;
      }

      setHasSentCode(true);
      setResendCooldown(EMAIL_RESEND_COOLDOWN_SECONDS);
      setInfoMessage(m.code_sent());
    } catch {
      resetCaptcha();
      setFormError(m.error_resend_code());
    } finally {
      setIsResending(false);
    }
  };

  return (
    <FlowPage
      title={m.verify_title()}
      description={
        <RichMessage
          parts={(hasSentCode ? m.verify_sent_description : m.verify_request_description).parts({
            address: normalizedEmail || m.verify_your_email(),
          })}
          tags={{
            email: (children) => (
              <strong className="font-medium break-all text-foreground">{children}</strong>
            ),
          }}
        />
      }
    >
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
      >
        <FieldGroup>
          {formError ? (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>{formError}</AlertTitle>
            </Alert>
          ) : infoMessage ? (
            <Alert variant="info">
              <AlertTitle>{infoMessage}</AlertTitle>
            </Alert>
          ) : null}

          <form.Field name="otp">
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0 ? true : undefined}>
                <FieldLabel htmlFor="otp">{m.code_label()}</FieldLabel>
                <div className="flex justify-center py-1">
                  <CodeInput
                    id="otp"
                    name={field.name}
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(value) => {
                      setFormError(null);
                      setInfoMessage(null);
                      field.handleChange(value);
                    }}
                    aria-invalid={field.state.meta.errors.length > 0}
                  />
                </div>
                <FieldDescription className="text-center">{m.code_validity()}</FieldDescription>
                <FieldError className="text-center" errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>

          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Field>
                <Button type="submit" loading={isSubmitting} disabled={isSubmitting}>
                  {m.verify_submit()}
                </Button>
              </Field>
            )}
          </form.Subscribe>

          <div className="flex flex-col gap-3 border-t pt-5">
            {hasSentCode && (
              <FieldDescription className="text-center">{m.verify_not_received()}</FieldDescription>
            )}
            <Turnstile
              ref={turnstileRef}
              action="resend-otp"
              onSuccess={(token) => setTurnstileToken(token)}
              onExpire={() => setTurnstileToken(null)}
              onError={() => {
                setTurnstileToken(null);
                setFormError(m.security_check_failed());
              }}
            />
            <Button
              type="button"
              variant="outline"
              loading={isResending}
              disabled={!turnstileToken || isResending || resendCooldown > 0}
              onClick={handleResendOtp}
              className="w-full"
            >
              {resendCooldown > 0
                ? m.code_resend_wait({ seconds: resendCooldown })
                : hasSentCode
                  ? m.code_resend()
                  : m.verify_send_code()}
            </Button>
          </div>

          <FieldDescription className="text-center">
            <Link
              to="/login"
              search={true}
              className="underline underline-offset-4 hover:text-primary"
            >
              {m.back_to_sign_in()}
            </Link>
          </FieldDescription>
        </FieldGroup>
      </form>
    </FlowPage>
  );
}
