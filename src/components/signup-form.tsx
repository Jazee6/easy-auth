import * as React from "react";
import { useNavigate, Link } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { CircleAlertIcon } from "lucide-react";

import { authClient } from "@/lib/auth-client";
import {
  composeAuthRequestHeaders,
  deriveSignupPayload,
  getPostSignupDestination,
  signupSchema,
  translateAuthError,
} from "@/lib/auth-policy";
import { getPendingOAuthVerificationUrl } from "@/lib/oauth-policy";
import { Button } from "@/components/ui/button";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { FlowPage } from "@/components/flow-page";
import { Turnstile, type TurnstileRef } from "@/components/turnstile";
import { LegalLinks } from "@/components/legal-links";
import { m } from "@/paraglide/messages";

export function SignupForm() {
  const navigate = useNavigate();
  const [formError, setFormError] = React.useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = React.useState<string | null>(null);
  const turnstileRef = React.useRef<TurnstileRef>(null);

  const resetCaptcha = () => {
    setTurnstileToken(null);
    turnstileRef.current?.reset();
  };

  const form = useForm({
    validators: {
      onSubmit: signupSchema,
    },
    defaultValues: {
      email: "",
      password: "",
    },
    onSubmit: async ({ value }) => {
      setFormError(null);
      if (!turnstileToken) {
        setFormError(m.security_check_required());
        return;
      }

      const payload = deriveSignupPayload({
        email: value.email,
        password: value.password,
      });

      try {
        const res = await authClient.signUp.email({
          ...payload,
          fetchOptions: {
            headers: composeAuthRequestHeaders("password-signup", turnstileToken),
          },
        });

        if (res.error) {
          setFormError(translateAuthError(res.error, "signup"));
          return;
        }

        const oauthVerificationUrl =
          typeof window === "undefined"
            ? null
            : getPendingOAuthVerificationUrl(window.location.search, {
                email: payload.email,
                codeSent: true,
              });
        if (oauthVerificationUrl) {
          window.location.assign(oauthVerificationUrl);
          return;
        }
        await navigate(getPostSignupDestination(payload.email));
      } catch (error) {
        setFormError(translateAuthError(error, "signup"));
      } finally {
        resetCaptcha();
      }
    },
  });

  return (
    <FlowPage title={m.signup_title()} note={<LegalLinks agreement />}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          e.stopPropagation();
          form.handleSubmit();
        }}
      >
        <FieldGroup>
          {formError && (
            <Alert variant="destructive">
              <CircleAlertIcon />
              <AlertTitle>{formError}</AlertTitle>
            </Alert>
          )}

          <form.Field name="email">
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
                <FieldLabel htmlFor="email">{m.field_email()}</FieldLabel>
                <Input
                  id="email"
                  name={field.name}
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    setFormError(null);
                    field.handleChange(e.target.value);
                  }}
                  aria-invalid={field.state.meta.errors.length > 0}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>

          <form.Field name="password">
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
                <FieldLabel htmlFor="password">{m.field_password()}</FieldLabel>
                <Input
                  id="password"
                  name={field.name}
                  type="password"
                  autoComplete="new-password"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    setFormError(null);
                    field.handleChange(e.target.value);
                  }}
                  aria-invalid={field.state.meta.errors.length > 0}
                />
                <FieldDescription>{m.reset_password_hint()}</FieldDescription>
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>

          <Turnstile
            ref={turnstileRef}
            action="signup"
            onSuccess={(token) => setTurnstileToken(token)}
            onExpire={() => setTurnstileToken(null)}
            onError={() => {
              setTurnstileToken(null);
              setFormError(m.security_check_failed());
            }}
          />

          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Field>
                <Button
                  type="submit"
                  loading={isSubmitting}
                  disabled={!turnstileToken || isSubmitting}
                >
                  {m.action_create_account()}
                </Button>
                <FieldDescription className="text-center">
                  {m.signup_has_account()}{" "}
                  <Link
                    to="/login"
                    search={true}
                    className="underline underline-offset-4 hover:text-primary"
                  >
                    {m.action_sign_in()}
                  </Link>
                </FieldDescription>
              </Field>
            )}
          </form.Subscribe>
        </FieldGroup>
      </form>
    </FlowPage>
  );
}
