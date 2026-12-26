import * as React from "react";
import { useRouter } from "@tanstack/react-router";
import { useForm } from "@tanstack/react-form";
import { Fingerprint } from "lucide-react";
import * as v from "valibot";
import { WebAuthnAbortService } from "@simplewebauthn/browser";

import { authClient } from "@/lib/auth-client";
import type { PasskeyItem } from "@/lib/auth-policy";
import {
  consumePasskeyRegistrationDraft,
  savePasskeyRegistrationDraft,
} from "@/lib/passkey-registration-draft";
import {
  isPasskeyCancellation,
  passkeyNameSchema,
  renamePasskeySchema,
  translatePasskeyError,
} from "@/lib/passkey-policy";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogOverlay,
  AlertDialogPortal,
} from "@/components/ui/alert-dialog";
import {
  ResponsiveDialog,
  ResponsiveDialogClose,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogNestedOverlay,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from "@/components/responsive-dialog";
import { LocalDateTime } from "@/components/local-date-time";
import { RichMessage } from "@/components/rich-message";
import { Button } from "@/components/ui/button";
import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemGroup,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { m } from "@/paraglide/messages";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";

const addPasskeyFormSchema = v.object({
  name: passkeyNameSchema,
});

const renamePasskeyFormSchema = v.object({
  name: renamePasskeySchema,
});

export interface PasskeySettingsProps {
  userId: string;
  resumeRegistration?: boolean;
  passkeys: PasskeyItem[];
  canDeletePasskey: (id: string) => boolean;
}

export function PasskeySettings({
  userId,
  resumeRegistration = false,
  passkeys,
  canDeletePasskey,
}: PasskeySettingsProps) {
  const router = useRouter();
  const [isManageDialogOpen, setIsManageDialogOpen] = React.useState(false);
  const hasResumedRegistration = React.useRef(false);

  const [isWebAuthnSupported, setIsWebAuthnSupported] = React.useState(true);
  const [isAddDialogOpen, setIsAddDialogOpen] = React.useState(false);
  const [addError, setAddError] = React.useState<string | null>(null);
  const isAddingRef = React.useRef(false);

  const [isRenameDialogOpen, setIsRenameDialogOpen] = React.useState(false);
  const [renameError, setRenameError] = React.useState<string | null>(null);
  const [targetPasskeyForRename, setTargetPasskeyForRename] = React.useState<PasskeyItem | null>(
    null,
  );

  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = React.useState(false);
  const [targetPasskeyForDelete, setTargetPasskeyForDelete] = React.useState<PasskeyItem | null>(
    null,
  );
  const [isDeletingPasskey, setIsDeletingPasskey] = React.useState(false);

  React.useEffect(() => {
    setIsWebAuthnSupported(typeof window !== "undefined" && Boolean(window.PublicKeyCredential));
    return () => {
      WebAuthnAbortService.cancelCeremony();
    };
  }, []);

  const cancelAddCeremony = () => {
    if (isAddingRef.current) {
      isAddingRef.current = false;
      try {
        WebAuthnAbortService.cancelCeremony();
      } catch {
        // Best effort: the ceremony may already have settled.
      }
    }
  };

  const addForm = useForm({
    validators: {
      onSubmit: addPasskeyFormSchema,
    },
    defaultValues: {
      name: "",
    },
    onSubmit: async ({ value }) => {
      isAddingRef.current = true;
      setAddError(null);
      try {
        const result = await authClient.passkey.addPasskey({
          name: value.name.trim() || undefined,
        });

        // Closing the dialog cancels the ceremony, but a passkey the server already
        // accepted stays registered, so success is reported either way.
        const wasCancelled = !isAddingRef.current;
        isAddingRef.current = false;

        if (result.error) {
          if (wasCancelled || isPasskeyCancellation(result.error)) return;
          const errorCode = (result.error as { code?: string } | null)?.code;
          if (errorCode === "SESSION_NOT_FRESH") {
            toast.add({
              title: m.passkey_sign_in_again(),
              type: "error",
            });
            try {
              savePasskeyRegistrationDraft(window.sessionStorage, userId, value.name.trim());
            } catch {
              toast.add({
                title: m.passkey_draft_failed(),
                description: m.passkey_draft_failed_description(),
                type: "error",
              });
            }
            window.location.assign(
              `/login?${new URLSearchParams({
                returnTo: "/sign-in-methods?resume=add-passkey",
              })}`,
            );
            return;
          }
          setAddError(translatePasskeyError(result.error));
          return;
        }

        setIsAddDialogOpen(false);
        toast.add({
          title: m.passkey_added(),
          type: "success",
        });
        await router.invalidate();
      } catch (err) {
        if (!isAddingRef.current) return;
        isAddingRef.current = false;
        if (isPasskeyCancellation(err)) return;
        setAddError(translatePasskeyError(err));
      }
    },
  });

  React.useEffect(() => {
    if (!resumeRegistration || hasResumedRegistration.current) return;
    hasResumedRegistration.current = true;

    try {
      const name = consumePasskeyRegistrationDraft(window.sessionStorage, userId);
      if (name !== null) {
        addForm.setFieldValue("name", name);
        setIsManageDialogOpen(true);
        setIsAddDialogOpen(true);
      }
    } catch {
      // Storage may be disabled; the user can still add a passkey manually.
    }

    void router.navigate({
      to: "/security",
      search: (previous) => ({ ...previous, resume: undefined }),
      replace: true,
    });
  }, [resumeRegistration, userId, addForm, router]);

  const renameForm = useForm({
    validators: {
      onSubmit: renamePasskeyFormSchema,
    },
    defaultValues: {
      name: "",
    },
    onSubmit: async ({ value }) => {
      if (!targetPasskeyForRename) return;

      setRenameError(null);
      try {
        const result = await authClient.passkey.updatePasskey({
          id: targetPasskeyForRename.id,
          name: value.name.trim(),
        });

        if (result.error) {
          setRenameError(translatePasskeyError(result.error));
          return;
        }

        setIsRenameDialogOpen(false);
        toast.add({
          title: m.passkey_renamed(),
          type: "success",
        });
        await router.invalidate();
      } catch (err) {
        setRenameError(translatePasskeyError(err));
      }
    },
  });

  const handleDeletePasskey = async () => {
    if (!targetPasskeyForDelete) return;

    setIsDeletingPasskey(true);
    try {
      const result = await authClient.passkey.deletePasskey({
        id: targetPasskeyForDelete.id,
      });

      if (result.error) {
        const errorCode = (result.error as { code?: string } | null)?.code;
        if (errorCode === "SESSION_NOT_FRESH") {
          toast.add({
            title: m.passkey_sign_in_again(),
            type: "error",
          });
          window.location.assign("/login?returnTo=/sign-in-methods");
          return;
        }
        toast.add({
          title: m.passkey_not_deleted(),
          description: translatePasskeyError(result.error),
          type: "error",
        });
        return;
      }

      setIsDeleteDialogOpen(false);
      toast.add({
        title: m.passkey_deleted(),
        type: "success",
      });
      await router.invalidate();
    } catch (err) {
      toast.add({
        title: m.passkey_not_deleted(),
        description: translatePasskeyError(err),
        type: "error",
      });
    } finally {
      setIsDeletingPasskey(false);
    }
  };

  const openRenameDialog = (pk: PasskeyItem) => {
    setTargetPasskeyForRename(pk);
    renameForm.setFieldValue("name", pk.name ?? "");
    setIsRenameDialogOpen(true);
  };

  const openDeleteDialog = (pk: PasskeyItem) => {
    setTargetPasskeyForDelete(pk);
    setIsDeleteDialogOpen(true);
  };

  return (
    <ResponsiveDialog open={isManageDialogOpen} onOpenChange={setIsManageDialogOpen}>
      <Item variant="outline">
        <ItemMedia variant="icon">
          <Fingerprint />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>{m.passkeys_title()}</ItemTitle>
          <ItemDescription>
            {passkeys.length === 0
              ? m.passkeys_empty()
              : m.passkeys_count({ count: passkeys.length })}
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          <ResponsiveDialogTrigger render={<Button variant="outline" size="sm" />}>
            {m.action_manage()}
          </ResponsiveDialogTrigger>
        </ItemActions>
      </Item>

      <ResponsiveDialogContent className="sm:max-w-lg">
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>{m.passkeys_manage_title()}</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {m.passkeys_manage_description()}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>

        {!isWebAuthnSupported && (
          <p className="text-sm text-destructive" role="status">
            {m.login_passkey_unsupported()}
          </p>
        )}

        {passkeys.length === 0 ? (
          <Empty className="border">
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <Fingerprint />
              </EmptyMedia>
              <EmptyTitle>{m.passkeys_empty()}</EmptyTitle>
              <EmptyDescription>{m.passkeys_empty_description()}</EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <ItemGroup className="max-h-[50dvh] overflow-y-auto">
            {passkeys.map((pk) => {
              const canDelete = canDeletePasskey(pk.id);
              return (
                <Item key={pk.id} variant="outline">
                  <ItemMedia variant="icon">
                    <Fingerprint />
                  </ItemMedia>
                  <ItemContent>
                    <ItemTitle>{pk.name || m.passkey()}</ItemTitle>
                    {pk.createdAt && (
                      <ItemDescription>
                        <RichMessage
                          parts={m.passkey_created.parts()}
                          tags={{
                            date: () => <LocalDateTime value={pk.createdAt!} format="date" />,
                          }}
                        />
                      </ItemDescription>
                    )}
                  </ItemContent>
                  <ItemActions>
                    <Button variant="ghost" size="sm" onClick={() => openRenameDialog(pk)}>
                      {m.passkey_rename()}
                    </Button>
                    {canDelete ? (
                      <Button variant="outline" size="sm" onClick={() => openDeleteDialog(pk)}>
                        {m.passkey_delete()}
                      </Button>
                    ) : (
                      <TooltipProvider>
                        <Tooltip>
                          {/* A disabled button gets no pointer or focus events, so the wrapper does. */}
                          <TooltipTrigger render={<span tabIndex={0} />}>
                            <Button variant="outline" size="sm" disabled>
                              {m.passkey_delete()}
                            </Button>
                          </TooltipTrigger>
                          <TooltipContent>{m.last_method()}</TooltipContent>
                        </Tooltip>
                      </TooltipProvider>
                    )}
                  </ItemActions>
                </Item>
              );
            })}
          </ItemGroup>
        )}

        <ResponsiveDialogFooter>
          <Button
            variant="outline"
            disabled={!isWebAuthnSupported}
            onClick={() => setIsAddDialogOpen(true)}
          >
            {m.passkey_add()}
          </Button>
        </ResponsiveDialogFooter>

        {/* Add Passkey Dialog */}
        <ResponsiveDialog
          open={isAddDialogOpen}
          onOpenChange={(open) => {
            setIsAddDialogOpen(open);
            if (!open) {
              cancelAddCeremony();
            }
          }}
          onOpenChangeComplete={(open) => {
            if (!open) {
              cancelAddCeremony();
              setAddError(null);
              addForm.reset();
            }
          }}
        >
          <ResponsiveDialogNestedOverlay />
          <ResponsiveDialogContent>
            <ResponsiveDialogHeader>
              <ResponsiveDialogTitle>{m.passkey_add()}</ResponsiveDialogTitle>
              <ResponsiveDialogDescription>
                {m.passkey_add_description()}
              </ResponsiveDialogDescription>
            </ResponsiveDialogHeader>
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                e.stopPropagation();
                addForm.handleSubmit();
              }}
            >
              <FieldGroup>
                <addForm.Field name="name">
                  {(field) => (
                    <Field>
                      <FieldLabel htmlFor="passkey-add-name">
                        {m.passkey_name_optional()}
                      </FieldLabel>
                      <Input
                        id="passkey-add-name"
                        name={field.name}
                        placeholder={m.passkey_name_placeholder()}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => {
                          setAddError(null);
                          field.handleChange(e.target.value);
                        }}
                        aria-invalid={field.state.meta.errors.length > 0}
                      />
                      <FieldError errors={field.state.meta.errors} />
                      {addError && <FieldError>{addError}</FieldError>}
                    </Field>
                  )}
                </addForm.Field>
              </FieldGroup>
              <ResponsiveDialogFooter className="mt-4">
                <addForm.Subscribe selector={(state) => state.isSubmitting}>
                  {(isSubmitting) => (
                    <>
                      <ResponsiveDialogClose
                        render={
                          <Button variant="outline" type="button" disabled={isSubmitting}>
                            {m.action_cancel()}
                          </Button>
                        }
                      />
                      <Button type="submit" loading={isSubmitting} disabled={isSubmitting}>
                        {m.action_continue()}
                      </Button>
                    </>
                  )}
                </addForm.Subscribe>
              </ResponsiveDialogFooter>
            </form>
          </ResponsiveDialogContent>
        </ResponsiveDialog>

        {/* Rename Passkey Dialog - retains targetPasskeyForRename until exit animation completes */}
        <ResponsiveDialog
          open={isRenameDialogOpen}
          onOpenChange={setIsRenameDialogOpen}
          onOpenChangeComplete={(open) => {
            if (!open) {
              setTargetPasskeyForRename(null);
              setRenameError(null);
              renameForm.reset();
            }
          }}
        >
          <ResponsiveDialogNestedOverlay />
          <ResponsiveDialogContent>
            <ResponsiveDialogHeader>
              <ResponsiveDialogTitle>{m.passkey_rename_title()}</ResponsiveDialogTitle>
            </ResponsiveDialogHeader>
            <form
              noValidate
              onSubmit={(e) => {
                e.preventDefault();
                e.stopPropagation();
                renameForm.handleSubmit();
              }}
            >
              <FieldGroup>
                <renameForm.Field name="name">
                  {(field) => (
                    <Field>
                      <FieldLabel htmlFor="passkey-rename-name">{m.passkey_name()}</FieldLabel>
                      <Input
                        id="passkey-rename-name"
                        name={field.name}
                        value={field.state.value}
                        onBlur={field.handleBlur}
                        onChange={(e) => {
                          setRenameError(null);
                          field.handleChange(e.target.value);
                        }}
                        aria-invalid={field.state.meta.errors.length > 0}
                      />
                      <FieldError errors={field.state.meta.errors} />
                      {renameError && <FieldError>{renameError}</FieldError>}
                    </Field>
                  )}
                </renameForm.Field>
              </FieldGroup>
              <ResponsiveDialogFooter className="mt-4">
                <renameForm.Subscribe selector={(state) => state.isSubmitting}>
                  {(isSubmitting) => (
                    <>
                      <ResponsiveDialogClose
                        render={
                          <Button variant="outline" type="button" disabled={isSubmitting}>
                            {m.action_cancel()}
                          </Button>
                        }
                      />
                      <Button type="submit" loading={isSubmitting} disabled={isSubmitting}>
                        {m.action_save()}
                      </Button>
                    </>
                  )}
                </renameForm.Subscribe>
              </ResponsiveDialogFooter>
            </form>
          </ResponsiveDialogContent>
        </ResponsiveDialog>

        {/* Delete Passkey AlertDialog - retains targetPasskeyForDelete until exit animation completes */}
        <AlertDialog
          open={isDeleteDialogOpen}
          onOpenChange={setIsDeleteDialogOpen}
          onOpenChangeComplete={(open) => {
            if (!open) {
              setTargetPasskeyForDelete(null);
              setIsDeletingPasskey(false);
            }
          }}
        >
          <AlertDialogPortal>
            <AlertDialogOverlay forceRender />
          </AlertDialogPortal>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>{m.passkey_delete_title()}</AlertDialogTitle>
              <AlertDialogDescription>{m.passkey_delete_description()}</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel disabled={isDeletingPasskey}>
                {m.action_cancel()}
              </AlertDialogCancel>
              <AlertDialogAction
                variant="destructive"
                loading={isDeletingPasskey}
                disabled={isDeletingPasskey}
                onClick={handleDeletePasskey}
              >
                {m.passkey_delete_submit()}
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}
