import { useState, type ReactNode } from "react";
import { useForm, useStore } from "@tanstack/react-form";
import { useRouter } from "@tanstack/react-router";
import * as v from "valibot";
import { CircleAlertIcon, Plus, X } from "lucide-react";

import { CopyButton } from "@/components/copy-button";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  ResponsiveDialog,
  ResponsiveDialogClose,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from "@/components/responsive-dialog";
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
  FieldTitle,
} from "@/components/ui/field";
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupInput,
} from "@/components/ui/input-group";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import {
  clientNameSchema,
  getClientPreset,
  getClientPresetLabel,
  postLogoutRedirectUriListSchema,
  redirectUriListSchema,
  signOutNotificationUrlSchema,
  translateOAuthManagementError,
  type ClientPreset,
  type ClientRegistrationInput,
} from "@/lib/oauth-policy";
import { createOAuthClient, updateOAuthClient } from "@/lib/oauth-server";
import { m } from "@/paraglide/messages";
import { toast } from "@/components/ui/toast";

const clientPresets = [
  {
    value: "web-confidential",
    applicationType: "web",
    authentication: "confidential",
    description: m.client_preset_web_description,
  },
  {
    value: "web-public",
    applicationType: "web",
    authentication: "public",
    description: m.client_preset_spa_description,
  },
  {
    value: "native-public",
    applicationType: "native",
    authentication: "public",
    description: m.client_preset_native_description,
  },
] as const;

type ApplicationType = (typeof clientPresets)[number]["applicationType"];

const presetValues = clientPresets.map((preset) => preset.value) as [
  ClientPreset,
  ...ClientPreset[],
];

const oauthClientDialogSchema = v.pipe(
  v.object({
    name: clientNameSchema,
    preset: v.picklist(presetValues),
    applicationType: v.picklist(["web", "native"]),
    authentication: v.picklist(["confidential", "public"]),
    redirectUris: redirectUriListSchema,
    postLogoutRedirectUris: postLogoutRedirectUriListSchema,
    signOutNotificationUrl: signOutNotificationUrlSchema,
  }),
  v.check(
    (input) => !(input.applicationType === "native" && input.authentication === "confidential"),
    () => m.client_error_public(),
  ),
);

type OAuthClientDialogValue = v.InferOutput<typeof oauthClientDialogSchema>;

const redirectUriHints: Record<ApplicationType, () => string> = {
  web: m.client_redirect_hint_web,
  native: m.client_redirect_hint_native,
};

export interface OAuthClientDialogClient {
  clientId: string;
  name: string | null;
  applicationType: string | null;
  tokenEndpointAuthMethod: string | null;
  redirectUris: string[];
  postLogoutRedirectUris: string[];
  signOutNotificationUrl: string | null;
  disabled?: boolean | null;
}

interface CreatedClient {
  clientId: string;
  name: string;
  clientSecret?: string;
}

interface OAuthClientDialogProps {
  client?: OAuthClientDialogClient;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function getDefaultValues(client?: OAuthClientDialogClient): OAuthClientDialogValue {
  const preset = getClientPreset(
    client?.applicationType,
    client?.tokenEndpointAuthMethod === "none",
  );
  const selectedPreset = clientPresets.find((item) => item.value === preset) ?? clientPresets[0];
  return {
    name: client?.name ?? "",
    preset,
    applicationType: client
      ? client.applicationType === "native"
        ? "native"
        : "web"
      : selectedPreset.applicationType,
    authentication: client
      ? client.tokenEndpointAuthMethod === "none"
        ? "public"
        : "confidential"
      : selectedPreset.authentication,
    redirectUris: client?.redirectUris.length ? [...client.redirectUris] : [""],
    postLogoutRedirectUris: [...(client?.postLogoutRedirectUris ?? [])],
    signOutNotificationUrl: client?.signOutNotificationUrl ?? "",
  };
}

function toRegistrationInput(value: OAuthClientDialogValue): ClientRegistrationInput {
  const preset = clientPresets.find((item) => item.value === value.preset) ?? clientPresets[0];
  return {
    name: value.name,
    applicationType: preset.applicationType,
    authentication: preset.authentication,
    redirectUris: value.redirectUris,
    postLogoutRedirectUris: value.postLogoutRedirectUris,
    signOutNotificationUrl: value.signOutNotificationUrl,
  };
}

export function OAuthClientDialog({
  client,
  open: controlledOpen,
  onOpenChange,
}: OAuthClientDialogProps) {
  const router = useRouter();
  const [internalOpen, setInternalOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CreatedClient | null>(null);
  const isEdit = Boolean(client);
  const open = controlledOpen ?? internalOpen;
  const form = useForm({
    defaultValues: getDefaultValues(client),
    validators: {
      onSubmit: oauthClientDialogSchema,
    },
    onSubmit: async ({ value }) => {
      setError(null);
      try {
        if (client) {
          const update = await updateOAuthClient({
            data: {
              clientId: client.clientId,
              name: value.name,
              applicationType: value.applicationType,
              authentication: value.authentication,
              redirectUris: value.redirectUris,
              postLogoutRedirectUris: value.postLogoutRedirectUris,
              signOutNotificationUrl: value.signOutNotificationUrl,
            },
          });
          toast.add(
            update.updated
              ? {
                  title: m.client_updated(),
                  type: "success",
                }
              : {
                  title: m.client_unchanged(),
                  type: "info",
                },
          );
          setOpen(false);
          if (update.updated) await router.invalidate();
          return;
        }

        const created = await createOAuthClient({ data: toRegistrationInput(value) });
        setResult(created);
        toast.add({
          title: m.client_registered(),
          type: "success",
        });
        await router.invalidate();
      } catch (cause) {
        setError(translateOAuthManagementError(cause));
      }
    },
  });

  const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

  function setOpen(nextOpen: boolean) {
    if (controlledOpen === undefined) setInternalOpen(nextOpen);
    onOpenChange?.(nextOpen);
  }

  function handleOpenChange(nextOpen: boolean) {
    // Closing mid-request would drop the one-time client secret in its response.
    if (!nextOpen && isSubmitting) return;
    setOpen(nextOpen);
  }

  function handleOpenChangeComplete(nextOpen: boolean) {
    if (nextOpen) return;
    form.reset(getDefaultValues(client));
    setError(null);
    setResult(null);
  }

  function renderUriList(list: {
    name: "redirectUris" | "postLogoutRedirectUris";
    legend: string;
    description: ReactNode;
    idPrefix: string;
    placeholder: string;
    /** Redirect URIs always keep one input; post-logout URIs may be empty. */
    keepOne: boolean;
  }) {
    return (
      <form.Field name={list.name} mode="array">
        {(field) => (
          <FieldSet>
            <FieldLegend variant="label">{list.legend}</FieldLegend>
            <FieldDescription>{list.description}</FieldDescription>
            <div className="flex flex-col gap-3">
              {field.state.value.map((_, index) => (
                <form.Field key={index} name={`${list.name}[${index}]`}>
                  {(subField) => {
                    const isInvalid = subField.state.meta.errors.length > 0;
                    return (
                      <Field data-invalid={isInvalid || undefined}>
                        <InputGroup>
                          <InputGroupInput
                            id={`${isEdit ? "edit" : "client"}-${list.idPrefix}-${index}`}
                            name={subField.name}
                            value={subField.state.value}
                            onBlur={subField.handleBlur}
                            onChange={(event) => {
                              setError(null);
                              subField.handleChange(event.target.value);
                            }}
                            aria-invalid={isInvalid}
                            placeholder={list.placeholder}
                          />
                          {(!list.keepOne || field.state.value.length > 1) && (
                            <InputGroupAddon align="inline-end">
                              <InputGroupButton
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={() => {
                                  setError(null);
                                  void field.removeValue(index);
                                }}
                                aria-label={m.client_uri_remove({ index: index + 1 })}
                              >
                                <X />
                              </InputGroupButton>
                            </InputGroupAddon>
                          )}
                        </InputGroup>
                        {isInvalid && <FieldError errors={subField.state.meta.errors} />}
                      </Field>
                    );
                  }}
                </form.Field>
              ))}
              <FieldError errors={field.state.meta.errors} />
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="w-full"
                onClick={() => {
                  setError(null);
                  field.pushValue("");
                }}
              >
                <Plus /> {m.client_uri_add()}
              </Button>
            </div>
          </FieldSet>
        )}
      </form.Field>
    );
  }

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={handleOpenChange}
      onOpenChangeComplete={handleOpenChangeComplete}
    >
      {!isEdit && (
        <ResponsiveDialogTrigger render={<Button />}>{m.client_register()}</ResponsiveDialogTrigger>
      )}
      <ResponsiveDialogContent className="sm:max-w-lg" showCloseButton={!isSubmitting}>
        {result ? (
          <RegistrationResult result={result} />
        ) : (
          <form
            noValidate
            onSubmit={(event) => {
              event.preventDefault();
              event.stopPropagation();
              void form.handleSubmit();
            }}
          >
            <ResponsiveDialogHeader>
              <ResponsiveDialogTitle>
                {isEdit ? m.client_edit_title() : m.client_register()}
              </ResponsiveDialogTitle>
              <ResponsiveDialogDescription>
                {isEdit ? m.client_edit_description() : m.client_register_description()}
              </ResponsiveDialogDescription>
            </ResponsiveDialogHeader>
            <FieldGroup className="mt-4">
              {error && (
                <Alert variant="destructive">
                  <CircleAlertIcon />
                  <AlertTitle>{error}</AlertTitle>
                </Alert>
              )}
              {isEdit ? (
                <Field>
                  <FieldTitle>{m.client_type()}</FieldTitle>
                  <p className="text-sm text-muted-foreground">
                    {getClientPresetLabel(form.state.values.preset)}
                  </p>
                </Field>
              ) : (
                <form.Field name="preset">
                  {(field) => (
                    <FieldSet>
                      <FieldLegend variant="label">{m.client_type()}</FieldLegend>
                      <RadioGroup
                        name={field.name}
                        value={field.state.value}
                        onValueChange={(value) => {
                          setError(null);
                          const nextPreset = clientPresets.find((item) => item.value === value);
                          if (!nextPreset) return;
                          field.handleChange(nextPreset.value);
                          form.setFieldValue("applicationType", nextPreset.applicationType);
                          form.setFieldValue("authentication", nextPreset.authentication);
                          // The field is hidden for Native applications, so it must not keep a value.
                          if (nextPreset.applicationType === "native") {
                            form.setFieldValue("signOutNotificationUrl", "");
                          }
                        }}
                      >
                        {clientPresets.map((preset) => (
                          <FieldLabel key={preset.value} htmlFor={`preset-${preset.value}`}>
                            <Field orientation="horizontal">
                              <FieldContent>
                                <FieldTitle>{getClientPresetLabel(preset.value)}</FieldTitle>
                                <FieldDescription>{preset.description()}</FieldDescription>
                              </FieldContent>
                              <RadioGroupItem value={preset.value} id={`preset-${preset.value}`} />
                            </Field>
                          </FieldLabel>
                        ))}
                      </RadioGroup>
                      <FieldError errors={field.state.meta.errors} />
                    </FieldSet>
                  )}
                </form.Field>
              )}
              <form.Field name="name">
                {(field) => (
                  <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
                    <FieldLabel htmlFor={isEdit ? "edit-client-name" : "client-name"}>
                      {m.client_name()}
                    </FieldLabel>
                    <InputGroup>
                      <InputGroupInput
                        id={isEdit ? "edit-client-name" : "client-name"}
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(event) => {
                          setError(null);
                          field.handleChange(event.target.value);
                        }}
                        aria-invalid={field.state.meta.errors.length > 0}
                      />
                    </InputGroup>
                    <FieldError errors={field.state.meta.errors} />
                  </Field>
                )}
              </form.Field>
              {renderUriList({
                name: "redirectUris",
                legend: m.client_redirect_uris(),
                description: (
                  <form.Subscribe selector={(state) => state.values.applicationType}>
                    {(applicationType) => redirectUriHints[applicationType as ApplicationType]()}
                  </form.Subscribe>
                ),
                idPrefix: "redirect-uri",
                placeholder: "https://app.example/callback",
                keepOne: true,
              })}
              {renderUriList({
                name: "postLogoutRedirectUris",
                legend: m.client_logout_uris(),
                description: m.client_logout_hint(),
                idPrefix: "post-logout-redirect-uri",
                placeholder: "https://app.example/",
                keepOne: false,
              })}
              <form.Subscribe selector={(state) => state.values.applicationType}>
                {(applicationType) =>
                  applicationType === "web" && (
                    <form.Field name="signOutNotificationUrl">
                      {(field) => {
                        const id = `${isEdit ? "edit" : "client"}-sign-out-notification-url`;
                        const isInvalid = field.state.meta.errors.length > 0;
                        return (
                          <Field data-invalid={isInvalid || undefined}>
                            <FieldLabel htmlFor={id}>{m.client_notification_url()}</FieldLabel>
                            <InputGroup>
                              <InputGroupInput
                                id={id}
                                name={field.name}
                                type="url"
                                value={field.state.value}
                                onBlur={field.handleBlur}
                                onChange={(event) => {
                                  setError(null);
                                  field.handleChange(event.target.value);
                                }}
                                aria-invalid={isInvalid}
                                placeholder="https://app.example/backchannel-logout"
                              />
                            </InputGroup>
                            <FieldDescription>{m.client_notification_hint()}</FieldDescription>
                            <FieldError errors={field.state.meta.errors} />
                          </Field>
                        );
                      }}
                    </form.Field>
                  )
                }
              </form.Subscribe>
            </FieldGroup>
            <ResponsiveDialogFooter className="mt-6">
              <ResponsiveDialogClose
                render={<Button type="button" variant="outline" disabled={isSubmitting} />}
              >
                {m.action_cancel()}
              </ResponsiveDialogClose>
              <Button type="submit" loading={isSubmitting} disabled={isSubmitting}>
                {isEdit ? m.client_save() : m.client_register()}
              </Button>
            </ResponsiveDialogFooter>
          </form>
        )}
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

function RegistrationResult({ result }: { result: CreatedClient }) {
  return (
    <>
      <ResponsiveDialogHeader>
        <ResponsiveDialogTitle>
          {result.clientSecret ? m.client_secret_title() : m.client_registered()}
        </ResponsiveDialogTitle>
        <ResponsiveDialogDescription>
          {result.clientSecret
            ? m.client_secret_description()
            : m.client_registered_description({ name: result.name })}
        </ResponsiveDialogDescription>
      </ResponsiveDialogHeader>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col gap-1.5">
          <p className="text-sm text-muted-foreground">{m.client_id()}</p>
          <CopyValueRow value={result.clientId} label={m.client_id()} />
        </div>
        {result.clientSecret && (
          <div className="flex flex-col gap-1.5">
            <p className="text-sm text-muted-foreground">{m.client_secret()}</p>
            <CopyValueRow value={result.clientSecret} label={m.client_secret()} />
          </div>
        )}
      </div>
      <ResponsiveDialogFooter>
        <ResponsiveDialogClose render={<Button type="button" />}>
          {m.action_done()}
        </ResponsiveDialogClose>
      </ResponsiveDialogFooter>
    </>
  );
}

export function CopyValueRow({ value, label }: { value: string; label: string }) {
  return (
    <div className="flex items-center gap-1 rounded-md bg-muted p-3 font-mono text-sm">
      <span className="min-w-0 flex-1 break-all">{value}</span>
      <CopyButton value={value} label={label} />
    </div>
  );
}
