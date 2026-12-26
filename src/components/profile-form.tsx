import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { CircleAlertIcon } from "lucide-react";

import { authClient } from "@/lib/auth-client";
import { getInitials, profileSchema, translateProfileError } from "@/lib/auth-policy";
import { Page } from "@/components/page";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "@/components/ui/toast";
import { m } from "@/paraglide/messages";

export function ProfileForm({
  user,
}: {
  user: {
    name: string;
    image?: string | null;
  };
}) {
  const router = useRouter();
  const [formError, setFormError] = useState<string | null>(null);
  const [previewImage, setPreviewImage] = useState(user.image ?? "");

  const form = useForm({
    defaultValues: {
      name: user.name,
      image: user.image ?? "",
    },
    validators: {
      onSubmit: profileSchema,
    },
    onSubmit: async ({ value }) => {
      const trimmedImage = value.image?.trim() || null;
      setFormError(null);

      try {
        const res = await authClient.updateUser({
          name: value.name.trim(),
          image: trimmedImage,
        });

        if (res.error) {
          setFormError(translateProfileError(res.error));
          return;
        }

        toast.add({
          title: m.profile_saved(),
          type: "success",
        });

        await router.invalidate();
      } catch (err) {
        setFormError(translateProfileError(err));
      }
    },
  });

  return (
    <Page>
      <PageHeader title={m.nav_profile()} description={m.profile_description()} />

      <form
        noValidate
        className="max-w-xl"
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
          <Avatar className="size-16">
            <AvatarImage src={previewImage || undefined} alt={user.name} />
            <AvatarFallback className="text-lg">
              {getInitials(form.getFieldValue("name") || user.name)}
            </AvatarFallback>
          </Avatar>

          <form.Field name="name">
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
                <FieldLabel htmlFor="name">{m.field_name()}</FieldLabel>
                <Input
                  id="name"
                  name={field.name}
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

          <form.Field name="image">
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
                <FieldLabel htmlFor="image">{m.profile_avatar()}</FieldLabel>
                <Input
                  id="image"
                  name={field.name}
                  type="url"
                  placeholder="https://example.com/avatar.jpg"
                  value={field.state.value}
                  onBlur={() => {
                    field.handleBlur();
                    setPreviewImage(field.state.value);
                  }}
                  onChange={(e) => {
                    setFormError(null);
                    field.handleChange(e.target.value);
                    setPreviewImage(e.target.value);
                  }}
                  aria-invalid={field.state.meta.errors.length > 0}
                />
                <FieldError errors={field.state.meta.errors} />
              </Field>
            )}
          </form.Field>

          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <Button type="submit" className="self-start" loading={isSubmitting}>
                {m.profile_save()}
              </Button>
            )}
          </form.Subscribe>
        </FieldGroup>
      </form>
    </Page>
  );
}
