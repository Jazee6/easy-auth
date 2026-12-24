import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { CircleAlertIcon } from "lucide-react";

import { authClient } from "@/lib/auth-client";
import { getInitials, profileSchema, translateProfileError } from "@/lib/auth-policy";
import { PageHeader } from "@/components/page-header";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { toast } from "@/components/ui/toast";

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
          title: "Profile updated",
          description: "Your profile has been updated successfully.",
          type: "success",
        });

        await router.invalidate();
      } catch (err) {
        setFormError(translateProfileError(err));
      }
    },
  });

  return (
    <div className="w-full max-w-2xl flex flex-col gap-6">
      <PageHeader title="Profile" description="Manage your account profile." />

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
          <div className="flex flex-col items-start py-2">
            <Avatar className="h-16 w-16">
              <AvatarImage src={previewImage || undefined} alt={user.name} />
              <AvatarFallback className="text-lg">
                {getInitials(form.getFieldValue("name") || user.name)}
              </AvatarFallback>
            </Avatar>
          </div>

          <form.Field name="name">
            {(field) => (
              <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
                <FieldLabel htmlFor="name">Nick Name</FieldLabel>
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
                <FieldLabel htmlFor="image">Avatar URL (Optional)</FieldLabel>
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
              <div className="pt-2">
                <Button type="submit" loading={isSubmitting}>
                  Save Changes
                </Button>
              </div>
            )}
          </form.Subscribe>
        </FieldGroup>
      </form>
    </div>
  );
}
