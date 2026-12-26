import * as React from "react";
import { Link } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { CircleAlertIcon } from "lucide-react";

import { authClient } from "@/lib/auth-client";
import { setupAdministratorSchema, translateSetupError } from "@/lib/setup-policy";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { FlowPage } from "@/components/flow-page";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { m } from "@/paraglide/messages";

export function SetupForm() {
  const [formError, setFormError] = React.useState<string | null>(null);
  const [isComplete, setIsComplete] = React.useState(false);

  const form = useForm({
    validators: { onSubmit: setupAdministratorSchema },
    defaultValues: { token: "", name: "", email: "", password: "" },
    onSubmit: async ({ value }) => {
      setFormError(null);
      try {
        const result = await authClient.$fetch("/setup/administrator", {
          method: "POST",
          body: value,
        });
        if (result.error) {
          setFormError(translateSetupError(result.error));
          return;
        }
        setIsComplete(true);
      } catch (error) {
        setFormError(translateSetupError(error));
      }
    },
  });

  if (isComplete) {
    return (
      <FlowPage title={m.setup_done_title()} description={m.setup_done_description()}>
        <Link data-slot="button" to="/login" className={buttonVariants({ className: "w-full" })}>
          {m.action_sign_in()}
        </Link>
      </FlowPage>
    );
  }

  return (
    <FlowPage title={m.setup_title()} description={m.setup_description()}>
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

          <form.Field name="token">
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
                <FieldLabel htmlFor="token">{m.setup_token()}</FieldLabel>
                <Input
                  id="token"
                  name={field.name}
                  type="password"
                  autoComplete="off"
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    setFormError(null);
                    field.handleChange(e.target.value);
                  }}
                  aria-invalid={field.state.meta.errors.length > 0}
                />
                <FieldDescription>{m.setup_token_hint()}</FieldDescription>
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>

          <form.Field name="name">
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
                <FieldLabel htmlFor="name">{m.field_name()}</FieldLabel>
                <Input
                  id="name"
                  name={field.name}
                  type="text"
                  autoComplete="name"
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
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>

          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Button type="submit" loading={isSubmitting} disabled={isSubmitting}>
                {m.setup_submit()}
              </Button>
            )}
          </form.Subscribe>
        </FieldGroup>
      </form>
    </FlowPage>
  );
}
