import * as React from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { CircleAlertIcon } from "lucide-react";

import { cn } from "@/lib/utils";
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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { InputOTP, InputOTPGroup, InputOTPSlot } from "@/components/ui/input-otp";
import { REGEXP_ONLY_DIGITS } from "input-otp";
import { Turnstile, type TurnstileRef } from "@/components/turnstile";

export interface VerifyEmailFormProps extends React.ComponentProps<typeof Card> {
  initialEmail?: string;
  /** Whether a code was just emailed; otherwise the visitor has to request one. */
  codeSent?: boolean;
}

export function VerifyEmailForm({
  initialEmail = "",
  codeSent = false,
  className,
  ...props
}: VerifyEmailFormProps) {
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
        setFormError("A valid login email is required to verify your email.");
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
      setFormError(`Please wait ${resendCooldown} seconds before requesting another code.`);
      return;
    }

    if (!turnstileToken) {
      setFormError("Please complete the security check to resend the code.");
      return;
    }

    if (!normalizedEmail) {
      setFormError("A valid email address is required to resend the code.");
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
      setInfoMessage("A new verification code has been sent to your email.");
    } catch {
      resetCaptcha();
      setFormError("Failed to resend verification code. Please try again.");
    } finally {
      setIsResending(false);
    }
  };

  return (
    <Card className={cn(className)} {...props}>
      <CardHeader>
        <CardTitle>Verify your email</CardTitle>
        <CardDescription>
          {hasSentCode
            ? "Enter the 6-digit verification code sent to "
            : "Request a 6-digit verification code below. We will send it to "}
          <strong className="text-foreground">{normalizedEmail || "your email"}</strong>
        </CardDescription>
      </CardHeader>
      <CardContent>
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
                  <FieldLabel htmlFor="otp">Verification code</FieldLabel>
                  <div className="flex justify-center py-1">
                    <InputOTP
                      id="otp"
                      name={field.name}
                      maxLength={6}
                      pattern={REGEXP_ONLY_DIGITS}
                      autoComplete="one-time-code"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(value) => {
                        setFormError(null);
                        setInfoMessage(null);
                        field.handleChange(value);
                      }}
                      aria-invalid={field.state.meta.errors.length > 0}
                    >
                      <InputOTPGroup>
                        <InputOTPSlot index={0} />
                        <InputOTPSlot index={1} />
                        <InputOTPSlot index={2} />
                        <InputOTPSlot index={3} />
                        <InputOTPSlot index={4} />
                        <InputOTPSlot index={5} />
                      </InputOTPGroup>
                    </InputOTP>
                  </div>
                  <FieldDescription className="text-center">
                    Code is valid for 5 minutes.
                  </FieldDescription>
                  <FieldError className="text-center" errors={field.state.meta.errors} />
                </Field>
              )}
            </form.Field>

            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <Field>
                  <Button type="submit" loading={isSubmitting} disabled={isSubmitting}>
                    Verify email
                  </Button>
                </Field>
              )}
            </form.Subscribe>

            <div className="pt-2 border-t border-border">
              <FieldDescription className="mb-2 text-center">
                {hasSentCode
                  ? "Didn't receive the code or it expired? Complete the check below to request a new code."
                  : "Complete the check below to receive a code."}
              </FieldDescription>
              <Turnstile
                ref={turnstileRef}
                action="resend-otp"
                onSuccess={(token) => setTurnstileToken(token)}
                onExpire={() => setTurnstileToken(null)}
                onError={() => {
                  setTurnstileToken(null);
                  setFormError("Security verification encountered an error. Please try again.");
                }}
              />
              <Button
                type="button"
                variant="outline"
                loading={isResending}
                disabled={!turnstileToken || isResending || resendCooldown > 0}
                onClick={handleResendOtp}
                className="w-full mt-2"
              >
                {resendCooldown > 0
                  ? `Resend code (${resendCooldown}s)`
                  : hasSentCode
                    ? "Resend code"
                    : "Send code"}
              </Button>
            </div>

            <FieldDescription className="text-center">
              Back to{" "}
              <Link
                to="/login"
                search={true}
                className="underline underline-offset-4 hover:text-primary"
              >
                Log in
              </Link>
            </FieldDescription>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}
