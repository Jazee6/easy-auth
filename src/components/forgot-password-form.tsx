import * as React from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { CircleAlertIcon } from "lucide-react";
import * as v from "valibot";

import { authClient } from "@/lib/auth-client";
import {
  composeAuthRequestHeaders,
  derivePasswordResetPayload,
  EMAIL_RESEND_COOLDOWN_SECONDS,
  emailSchema,
  getPasswordResetRequestSuccessMessage,
  getPostPasswordResetRedirect,
  normalizeEmail,
  passwordResetCompletionSchema,
  translateAuthError,
} from "@/lib/auth-policy";
import { Button } from "@/components/ui/button";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { CodeInput } from "@/components/code-input";
import { FlowPage } from "@/components/flow-page";
import { Turnstile, type TurnstileRef } from "@/components/turnstile";
import { m } from "@/paraglide/messages";

export interface ForgotPasswordFormProps {
  initialEmail?: string;
  action?: "set" | "reset";
}

// Request 步只需校验 email，其余字段交给 complete 步的 completion schema
const passwordResetRequestFormSchema: v.GenericSchema<{
  email: string;
  otp: string;
  password: string;
  confirmPassword: string;
}> = v.object({
  email: emailSchema,
  otp: v.string(),
  password: v.string(),
  confirmPassword: v.string(),
});

export function ForgotPasswordForm({
  initialEmail = "",
  action = "reset",
}: ForgotPasswordFormProps) {
  const navigate = useNavigate();
  const [step, setStep] = React.useState<"request" | "complete">("request");
  const [formError, setFormError] = React.useState<string | null>(null);
  const [infoMessage, setInfoMessage] = React.useState<string | null>(null);
  const [isRequesting, setIsRequesting] = React.useState(false);
  const [resendCooldown, setResendCooldown] = React.useState(0);
  const [turnstileToken, setTurnstileToken] = React.useState<string | null>(null);
  const turnstileRef = React.useRef<TurnstileRef>(null);

  const title = action === "set" ? m.reset_set_title() : m.reset_title();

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
      onSubmit: step === "request" ? passwordResetRequestFormSchema : passwordResetCompletionSchema,
    },
    defaultValues: {
      email: normalizeEmail(initialEmail),
      otp: "",
      password: "",
      confirmPassword: "",
    },
    onSubmit: async ({ value }) => {
      setFormError(null);

      if (step === "request") {
        await handleRequestCode(value.email);
        return;
      }

      try {
        const res = await authClient.emailOtp.resetPassword(
          derivePasswordResetPayload({
            email: value.email,
            otp: value.otp,
            password: value.password,
          }),
        );

        if (res.error) {
          setFormError(translateAuthError(res.error, "reset-password"));
          return;
        }

        toast.add({
          title: m.reset_done_title(),
          description: m.reset_done_description(),
          type: "success",
        });
        await navigate({ to: getPostPasswordResetRedirect() });
      } catch (error) {
        setFormError(translateAuthError(error, "reset-password"));
      }
    },
  });

  const handleRequestCode = async (emailValue: string) => {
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

    const email = normalizeEmail(emailValue);
    setIsRequesting(true);
    try {
      const res = await authClient.emailOtp.requestPasswordReset({
        email,
        fetchOptions: {
          headers: composeAuthRequestHeaders("password-reset-request", turnstileToken),
        },
      });

      if (res.error) {
        setFormError(translateAuthError(res.error, "request-password-reset"));
        return;
      }

      form.setFieldValue("email", email);
      setStep("complete");
      setResendCooldown(EMAIL_RESEND_COOLDOWN_SECONDS);
      setInfoMessage(getPasswordResetRequestSuccessMessage());
    } catch (error) {
      setFormError(translateAuthError(error, "request-password-reset"));
    } finally {
      setIsRequesting(false);
      resetCaptcha();
    }
  };

  return (
    <FlowPage
      title={title}
      description={
        step === "request" ? m.reset_request_description() : m.reset_complete_description()
      }
    >
      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          event.stopPropagation();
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

          {step === "request" && (
            <form.Field name="email">
              {(field) => (
                <Field data-invalid={field.state.meta.errors.length > 0 ? true : undefined}>
                  <FieldLabel htmlFor="reset-email">{m.field_email()}</FieldLabel>
                  <Input
                    id="reset-email"
                    name={field.name}
                    type="email"
                    autoComplete="email"
                    placeholder="you@example.com"
                    value={field.state.value}
                    onBlur={field.handleBlur}
                    onChange={(event) => {
                      setFormError(null);
                      field.handleChange(event.target.value);
                    }}
                    aria-invalid={field.state.meta.errors.length > 0}
                  />
                  <FieldError errors={field.state.meta.errors} />
                </Field>
              )}
            </form.Field>
          )}

          {step === "complete" && (
            <>
              <form.Field name="otp">
                {(field) => (
                  <Field data-invalid={field.state.meta.errors.length > 0 ? true : undefined}>
                    <FieldLabel htmlFor="reset-otp">{m.code_label()}</FieldLabel>
                    <div className="flex justify-center py-1">
                      <CodeInput
                        id="reset-otp"
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(value) => {
                          setFormError(null);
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

              <form.Field name="password">
                {(field) => (
                  <Field data-invalid={field.state.meta.errors.length > 0 ? true : undefined}>
                    <FieldLabel htmlFor="new-password">{m.reset_new_password()}</FieldLabel>
                    <Input
                      id="new-password"
                      name={field.name}
                      type="password"
                      autoComplete="new-password"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => {
                        setFormError(null);
                        field.handleChange(event.target.value);
                      }}
                      aria-invalid={field.state.meta.errors.length > 0}
                    />
                    <FieldDescription>{m.reset_password_hint()}</FieldDescription>
                    <FieldError errors={field.state.meta.errors} />
                  </Field>
                )}
              </form.Field>

              <form.Field name="confirmPassword">
                {(field) => (
                  <Field data-invalid={field.state.meta.errors.length > 0 ? true : undefined}>
                    <FieldLabel htmlFor="confirm-password">{m.reset_confirm_password()}</FieldLabel>
                    <Input
                      id="confirm-password"
                      name={field.name}
                      type="password"
                      autoComplete="new-password"
                      value={field.state.value}
                      onBlur={field.handleBlur}
                      onChange={(event) => {
                        setFormError(null);
                        field.handleChange(event.target.value);
                      }}
                      aria-invalid={field.state.meta.errors.length > 0}
                    />
                    <FieldError errors={field.state.meta.errors} />
                  </Field>
                )}
              </form.Field>
            </>
          )}

          <div className="flex flex-col gap-4">
            <Turnstile
              ref={turnstileRef}
              action="password-reset-request"
              onSuccess={setTurnstileToken}
              onExpire={() => setTurnstileToken(null)}
              onError={() => {
                setTurnstileToken(null);
                setFormError(m.security_check_failed());
              }}
            />

            {step === "request" ? (
              <form.Subscribe selector={(state) => state.isSubmitting}>
                {(isSubmitting) => (
                  <Button
                    type="submit"
                    loading={isSubmitting || isRequesting}
                    disabled={!turnstileToken || isSubmitting || isRequesting}
                  >
                    {m.reset_send_code()}
                  </Button>
                )}
              </form.Subscribe>
            ) : (
              <div className="flex flex-col gap-2.5">
                <form.Subscribe selector={(state) => state.isSubmitting}>
                  {(isSubmitting) => (
                    <Button type="submit" loading={isSubmitting} disabled={isSubmitting}>
                      {action === "set" ? m.reset_set_title() : m.reset_title()}
                    </Button>
                  )}
                </form.Subscribe>
                <Button
                  type="button"
                  variant="outline"
                  loading={isRequesting}
                  disabled={!turnstileToken || isRequesting || resendCooldown > 0}
                  onClick={() => handleRequestCode(form.getFieldValue("email"))}
                >
                  {resendCooldown > 0
                    ? m.code_resend_wait({ seconds: resendCooldown })
                    : m.code_resend()}
                </Button>
              </div>
            )}

            <FieldDescription className="text-center">
              <Link to="/login" className="underline underline-offset-4 hover:text-primary">
                {m.back_to_sign_in()}
              </Link>
            </FieldDescription>
          </div>
        </FieldGroup>
      </form>
    </FlowPage>
  );
}
