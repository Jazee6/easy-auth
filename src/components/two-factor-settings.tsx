import * as React from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { useForm, useStore } from "@tanstack/react-form";
import { Download, KeyRound, ShieldCheck } from "lucide-react";
import encodeQR from "qr";

import { TwoFactorBadge } from "@/components/account-badges";
import { CodeInput } from "@/components/code-input";
import { CopyButton } from "@/components/copy-button";
import { PageSection } from "@/components/page";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button, buttonVariants } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import {
  ResponsiveDialog,
  ResponsiveDialogContent,
  ResponsiveDialogDescription,
  ResponsiveDialogFooter,
  ResponsiveDialogHeader,
  ResponsiveDialogTitle,
  ResponsiveDialogTrigger,
} from "@/components/responsive-dialog";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Item,
  ItemActions,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from "@/components/ui/item";
import { toast } from "@/components/ui/toast";
import { m } from "@/paraglide/messages";
import {
  accountSecurityError,
  backupCodesText,
  getTotpSecret,
  hasSecurityCleanupWarning,
  passwordConfirmationSchema,
  shouldRefreshTwoFactorStatusAfterClose,
  totpVerificationSchema,
} from "@/lib/account-security";
import { authClient } from "@/lib/auth-client";
import type { TwoFactorAccountStatus } from "@/lib/two-factor-management";

function TotpQrCode({ value }: { value: string }) {
  const modules = encodeQR(value, "raw", { border: 4, ecc: "medium" });
  const size = modules.length;
  const path = modules
    .flatMap((row, y) => row.flatMap((filled, x) => (filled ? [`M${x} ${y}h1v1H${x}z`] : [])))
    .join("");

  return (
    <svg
      role="img"
      aria-label={m.two_factor_qr_label()}
      viewBox={`0 0 ${size} ${size}`}
      className="size-52 rounded-md bg-white p-2"
      shapeRendering="crispEdges"
    >
      <rect width={size} height={size} fill="white" />
      <path d={path} fill="black" />
    </svg>
  );
}

function downloadBackupCodes(codes: string[]) {
  const url = URL.createObjectURL(
    new Blob([`${backupCodesText(codes)}\n`], { type: "text/plain;charset=utf-8" }),
  );
  const link = document.createElement("a");
  link.href = url;
  link.download = "easy-auth-backup-codes.txt";
  link.click();
  URL.revokeObjectURL(url);
}

function BackupCodes({
  codes,
  acknowledged,
  onAcknowledgedChange,
}: {
  codes: string[];
  acknowledged: boolean;
  onAcknowledgedChange: (checked: boolean) => void;
}) {
  return (
    <FieldGroup>
      <Alert>
        <ShieldCheck />
        <AlertTitle>{m.backup_codes_notice()}</AlertTitle>
      </Alert>
      <div className="grid grid-cols-2 gap-2 rounded-md border bg-muted/30 p-4 font-mono text-sm sm:grid-cols-3">
        {codes.map((code) => (
          <span key={code}>{code}</span>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        <CopyButton value={backupCodesText(codes)} label={m.backup_codes()} variant="outline">
          {m.backup_codes_copy()}
        </CopyButton>
        <Button type="button" variant="outline" onClick={() => downloadBackupCodes(codes)}>
          <Download />
          {m.backup_codes_download()}
        </Button>
      </div>
      <Field orientation="horizontal">
        <Checkbox
          id="backup-codes-saved"
          checked={acknowledged}
          onCheckedChange={onAcknowledgedChange}
        />
        <FieldLabel htmlFor="backup-codes-saved">{m.backup_codes_saved()}</FieldLabel>
      </Field>
    </FieldGroup>
  );
}

function cleanupWarning(data: unknown) {
  if (!hasSecurityCleanupWarning(data)) return;
  toast.add({
    title: m.two_factor_cleanup_title(),
    description: m.two_factor_cleanup_description(),
    type: "warning",
  });
}

function EnrollmentDialog() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [discardOpen, setDiscardOpen] = React.useState(false);
  const [stage, setStage] = React.useState<"password" | "setup" | "codes">("password");
  const [totpURI, setTotpURI] = React.useState("");
  const [backupCodes, setBackupCodes] = React.useState<string[]>([]);
  const [acknowledged, setAcknowledged] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const allowClose = React.useRef(false);
  const refreshAfterClose = React.useRef(false);

  const passwordForm = useForm({
    defaultValues: { password: "" },
    validators: { onSubmit: passwordConfirmationSchema },
    onSubmit: async ({ value }) => {
      setFormError(null);
      try {
        const result = await authClient.twoFactor.enable({
          password: value.password,
          method: "totp",
        });
        if (result.error) {
          setFormError(accountSecurityError(result.error, m.two_factor_setup_failed()));
          return;
        }
        if (!result.data || result.data.method !== "totp") {
          setFormError(m.two_factor_setup_failed());
          return;
        }
        setTotpURI(result.data.totpURI);
        setBackupCodes(result.data.backupCodes);
        setStage("setup");
      } catch (error) {
        setFormError(accountSecurityError(error, m.two_factor_setup_failed()));
      }
    },
  });

  const verificationForm = useForm({
    defaultValues: { code: "" },
    validators: { onSubmit: totpVerificationSchema },
    onSubmit: async ({ value }) => {
      setFormError(null);
      try {
        const result = await authClient.twoFactor.verifyTotp({
          code: value.code,
          trustDevice: false,
        });
        if (result.error) {
          setFormError(accountSecurityError(result.error, m.two_factor_verify_failed()));
          return;
        }
        cleanupWarning(result.data);
        refreshAfterClose.current = true;
        setStage("codes");
        toast.add({
          title: m.two_factor_enabled_title(),
          description: m.two_factor_enabled_description(),
          type: "success",
        });
      } catch (error) {
        setFormError(accountSecurityError(error, m.two_factor_verify_failed()));
      }
    },
  });

  const reset = () => {
    setStage("password");
    setTotpURI("");
    setBackupCodes([]);
    setAcknowledged(false);
    setFormError(null);
    allowClose.current = false;
    refreshAfterClose.current = false;
    passwordForm.reset();
    verificationForm.reset();
  };

  // Closing mid-request would drop the setup key or Backup Codes in its response.
  const isConfirming = useStore(passwordForm.store, (state) => state.isSubmitting);
  const isVerifying = useStore(verificationForm.store, (state) => state.isSubmitting);
  const isBusy = isConfirming || isVerifying;

  const requestOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setOpen(true);
      return;
    }
    if (isBusy) return;
    if (stage === "codes" && !acknowledged && !allowClose.current) {
      setDiscardOpen(true);
      return;
    }
    setOpen(false);
  };

  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={requestOpenChange}
        onOpenChangeComplete={(nextOpen) => {
          const shouldRefresh = shouldRefreshTwoFactorStatusAfterClose(
            nextOpen,
            refreshAfterClose.current,
          );
          if (!nextOpen) reset();
          if (shouldRefresh) void router.invalidate();
        }}
      >
        <ResponsiveDialogTrigger render={<Button size="sm" />}>
          {m.two_factor_setup()}
        </ResponsiveDialogTrigger>
        <ResponsiveDialogContent className="sm:max-w-lg" showCloseButton={!isBusy}>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>
              {stage === "password"
                ? m.two_factor_password_title()
                : stage === "setup"
                  ? m.two_factor_connect_title()
                  : m.backup_codes_save_title()}
            </ResponsiveDialogTitle>
            <ResponsiveDialogDescription>
              {stage === "password"
                ? m.two_factor_password_description()
                : stage === "setup"
                  ? m.two_factor_connect_description()
                  : m.backup_codes_save_description()}
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>

          {stage === "password" && (
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                event.stopPropagation();
                void passwordForm.handleSubmit();
              }}
            >
              <passwordForm.Subscribe selector={(state) => state.isSubmitting}>
                {(isSubmitting) => (
                  <FieldGroup>
                    {formError && <FieldError errors={[{ message: formError }]} />}
                    <passwordForm.Field name="password">
                      {(field) => (
                        <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
                          <FieldLabel htmlFor="two-factor-password">
                            {m.two_factor_current_password()}
                          </FieldLabel>
                          <Input
                            id="two-factor-password"
                            name={field.name}
                            type="password"
                            autoComplete="current-password"
                            autoFocus
                            disabled={isSubmitting}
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
                    </passwordForm.Field>
                    <ResponsiveDialogFooter>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isSubmitting}
                        onClick={() => setOpen(false)}
                      >
                        {m.action_cancel()}
                      </Button>
                      <Button type="submit" loading={isSubmitting} disabled={isSubmitting}>
                        {m.action_continue()}
                      </Button>
                    </ResponsiveDialogFooter>
                  </FieldGroup>
                )}
              </passwordForm.Subscribe>
            </form>
          )}

          {stage === "setup" && (
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                event.stopPropagation();
                void verificationForm.handleSubmit();
              }}
            >
              <verificationForm.Subscribe selector={(state) => state.isSubmitting}>
                {(isSubmitting) => (
                  <FieldGroup>
                    <div className="flex justify-center">
                      <TotpQrCode value={totpURI} />
                    </div>
                    <Field>
                      <FieldLabel htmlFor="manual-setup-key">{m.two_factor_key()}</FieldLabel>
                      <div className="flex gap-2">
                        <Input
                          id="manual-setup-key"
                          readOnly
                          value={getTotpSecret(totpURI)}
                          className="font-mono"
                        />
                        <CopyButton
                          value={getTotpSecret(totpURI)}
                          label={m.two_factor_key()}
                          variant="outline"
                          size="icon"
                        />
                      </div>
                    </Field>
                    {formError && <FieldError errors={[{ message: formError }]} />}
                    <verificationForm.Field name="code">
                      {(field) => (
                        <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
                          <FieldLabel htmlFor="enrollment-totp">
                            {m.two_factor_totp_label()}
                          </FieldLabel>
                          <div className="flex justify-center py-1">
                            <CodeInput
                              id="enrollment-totp"
                              name={field.name}
                              disabled={isSubmitting}
                              value={field.state.value}
                              onBlur={field.handleBlur}
                              onChange={(value) => {
                                setFormError(null);
                                field.handleChange(value);
                              }}
                              aria-invalid={field.state.meta.errors.length > 0}
                            />
                          </div>
                          <FieldError errors={field.state.meta.errors} />
                        </Field>
                      )}
                    </verificationForm.Field>
                    <ResponsiveDialogFooter>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isSubmitting}
                        onClick={() => setOpen(false)}
                      >
                        {m.action_cancel()}
                      </Button>
                      <Button type="submit" loading={isSubmitting} disabled={isSubmitting}>
                        {m.two_factor_enable()}
                      </Button>
                    </ResponsiveDialogFooter>
                  </FieldGroup>
                )}
              </verificationForm.Subscribe>
            </form>
          )}

          {stage === "codes" && (
            <>
              <BackupCodes
                codes={backupCodes}
                acknowledged={acknowledged}
                onAcknowledgedChange={setAcknowledged}
              />
              <ResponsiveDialogFooter>
                <Button
                  disabled={!acknowledged}
                  onClick={() => {
                    allowClose.current = true;
                    setOpen(false);
                  }}
                >
                  {m.action_done()}
                </Button>
              </ResponsiveDialogFooter>
            </>
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>

      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{m.backup_codes_leave_title()}</AlertDialogTitle>
            <AlertDialogDescription>{m.backup_codes_leave_description()}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{m.backup_codes_leave_back()}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                allowClose.current = true;
                setDiscardOpen(false);
                setOpen(false);
              }}
            >
              {m.backup_codes_leave_submit()}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function RegenerateBackupCodesDialog() {
  const [open, setOpen] = React.useState(false);
  const [discardOpen, setDiscardOpen] = React.useState(false);
  const [codes, setCodes] = React.useState<string[] | null>(null);
  const [acknowledged, setAcknowledged] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const allowClose = React.useRef(false);

  const form = useForm({
    defaultValues: { password: "" },
    validators: { onSubmit: passwordConfirmationSchema },
    onSubmit: async ({ value }) => {
      setFormError(null);
      try {
        const result = await authClient.twoFactor.generateBackupCodes({ password: value.password });
        if (result.error) {
          setFormError(accountSecurityError(result.error, m.backup_codes_generate_failed()));
          return;
        }
        setCodes(result.data?.backupCodes ?? []);
        toast.add({
          title: m.backup_codes_generated(),
          type: "success",
        });
      } catch (error) {
        setFormError(accountSecurityError(error, m.backup_codes_generate_failed()));
      }
    },
  });

  const reset = () => {
    setCodes(null);
    setAcknowledged(false);
    setFormError(null);
    allowClose.current = false;
    form.reset();
  };

  // Closing mid-request would drop the new Backup Codes after the old set is invalid.
  const isBusy = useStore(form.store, (state) => state.isSubmitting);

  const requestOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setOpen(true);
      return;
    }
    if (isBusy) return;
    if (codes && !acknowledged && !allowClose.current) {
      setDiscardOpen(true);
      return;
    }
    setOpen(false);
  };

  return (
    <>
      <ResponsiveDialog
        open={open}
        onOpenChange={requestOpenChange}
        onOpenChangeComplete={(nextOpen) => {
          if (!nextOpen) reset();
        }}
      >
        <ResponsiveDialogTrigger render={<Button variant="outline" size="sm" />}>
          {m.backup_codes_generate()}
        </ResponsiveDialogTrigger>
        <ResponsiveDialogContent className="sm:max-w-lg" showCloseButton={!isBusy}>
          <ResponsiveDialogHeader>
            <ResponsiveDialogTitle>
              {codes ? m.backup_codes_save_title() : m.backup_codes_generate_title()}
            </ResponsiveDialogTitle>
            <ResponsiveDialogDescription>
              {codes ? m.backup_codes_save_description() : m.backup_codes_generate_description()}
            </ResponsiveDialogDescription>
          </ResponsiveDialogHeader>
          {codes ? (
            <>
              <BackupCodes
                codes={codes}
                acknowledged={acknowledged}
                onAcknowledgedChange={setAcknowledged}
              />
              <ResponsiveDialogFooter>
                <Button
                  disabled={!acknowledged}
                  onClick={() => {
                    allowClose.current = true;
                    setOpen(false);
                  }}
                >
                  {m.action_done()}
                </Button>
              </ResponsiveDialogFooter>
            </>
          ) : (
            <form
              noValidate
              onSubmit={(event) => {
                event.preventDefault();
                event.stopPropagation();
                void form.handleSubmit();
              }}
            >
              <form.Subscribe selector={(state) => state.isSubmitting}>
                {(isSubmitting) => (
                  <FieldGroup>
                    {formError && <FieldError errors={[{ message: formError }]} />}
                    <form.Field name="password">
                      {(field) => (
                        <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
                          <FieldLabel htmlFor="regenerate-backup-password">
                            {m.two_factor_current_password()}
                          </FieldLabel>
                          <Input
                            id="regenerate-backup-password"
                            name={field.name}
                            type="password"
                            autoComplete="current-password"
                            autoFocus
                            disabled={isSubmitting}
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
                    <ResponsiveDialogFooter>
                      <Button
                        type="button"
                        variant="outline"
                        disabled={isSubmitting}
                        onClick={() => setOpen(false)}
                      >
                        {m.action_cancel()}
                      </Button>
                      <Button type="submit" loading={isSubmitting} disabled={isSubmitting}>
                        {m.backup_codes_generate_submit()}
                      </Button>
                    </ResponsiveDialogFooter>
                  </FieldGroup>
                )}
              </form.Subscribe>
            </form>
          )}
        </ResponsiveDialogContent>
      </ResponsiveDialog>

      <AlertDialog open={discardOpen} onOpenChange={setDiscardOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{m.backup_codes_leave_title()}</AlertDialogTitle>
            <AlertDialogDescription>{m.backup_codes_leave_description()}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{m.backup_codes_leave_back()}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                allowClose.current = true;
                setDiscardOpen(false);
                setOpen(false);
              }}
            >
              {m.backup_codes_leave_submit()}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

function DisableTwoFactorDialog() {
  const router = useRouter();
  const [open, setOpen] = React.useState(false);
  const [formError, setFormError] = React.useState<string | null>(null);
  const refreshAfterClose = React.useRef(false);

  const form = useForm({
    defaultValues: { password: "" },
    validators: { onSubmit: passwordConfirmationSchema },
    onSubmit: async ({ value }) => {
      setFormError(null);
      try {
        const result = await authClient.twoFactor.disable({ password: value.password });
        if (result.error) {
          setFormError(accountSecurityError(result.error, m.two_factor_disable_failed()));
          return;
        }
        cleanupWarning(result.data);
        refreshAfterClose.current = true;
        setOpen(false);
        toast.add({
          title: m.two_factor_disabled_title(),
          description: m.two_factor_disabled_description(),
          type: "success",
        });
      } catch (error) {
        setFormError(accountSecurityError(error, m.two_factor_disable_failed()));
      }
    },
  });
  const isBusy = useStore(form.store, (state) => state.isSubmitting);

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (nextOpen || !isBusy) setOpen(nextOpen);
      }}
      onOpenChangeComplete={(nextOpen) => {
        const shouldRefresh = shouldRefreshTwoFactorStatusAfterClose(
          nextOpen,
          refreshAfterClose.current,
        );
        if (!nextOpen) {
          setFormError(null);
          refreshAfterClose.current = false;
          form.reset();
        }
        if (shouldRefresh) void router.invalidate();
      }}
    >
      <ResponsiveDialogTrigger render={<Button variant="outline" size="sm" />}>
        {m.two_factor_disable()}
      </ResponsiveDialogTrigger>
      <ResponsiveDialogContent showCloseButton={!isBusy}>
        <ResponsiveDialogHeader>
          <ResponsiveDialogTitle>{m.two_factor_disable_title()}</ResponsiveDialogTitle>
          <ResponsiveDialogDescription>
            {m.two_factor_disable_description()}
          </ResponsiveDialogDescription>
        </ResponsiveDialogHeader>
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void form.handleSubmit();
          }}
        >
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(isSubmitting) => (
              <FieldGroup>
                {formError && <FieldError errors={[{ message: formError }]} />}
                <form.Field name="password">
                  {(field) => (
                    <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
                      <FieldLabel htmlFor="disable-two-factor-password">
                        {m.two_factor_current_password()}
                      </FieldLabel>
                      <Input
                        id="disable-two-factor-password"
                        name={field.name}
                        type="password"
                        autoComplete="current-password"
                        autoFocus
                        disabled={isSubmitting}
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
                <ResponsiveDialogFooter>
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isSubmitting}
                    onClick={() => setOpen(false)}
                  >
                    {m.action_cancel()}
                  </Button>
                  <Button
                    type="submit"
                    variant="destructive"
                    loading={isSubmitting}
                    disabled={isSubmitting}
                  >
                    {m.two_factor_disable()}
                  </Button>
                </ResponsiveDialogFooter>
              </FieldGroup>
            )}
          </form.Subscribe>
        </form>
      </ResponsiveDialogContent>
    </ResponsiveDialog>
  );
}

export function TwoFactorSettings({
  status,
  email,
}: {
  status: TwoFactorAccountStatus;
  email: string;
}) {
  return (
    <PageSection title={m.two_factor_section()}>
      <Item variant="outline">
        <ItemMedia variant="icon">
          <ShieldCheck />
        </ItemMedia>
        <ItemContent>
          <ItemTitle>
            {m.two_factor_app()}
            <TwoFactorBadge enabled={status.enabled} />
          </ItemTitle>
          <ItemDescription>
            {!status.hasLocalPassword && !status.enabled
              ? m.two_factor_needs_password()
              : m.two_factor_description()}
          </ItemDescription>
        </ItemContent>
        <ItemActions>
          {status.enabled ? (
            <>
              <RegenerateBackupCodesDialog />
              <DisableTwoFactorDialog />
            </>
          ) : status.hasLocalPassword ? (
            <EnrollmentDialog />
          ) : (
            <Link
              to="/forgot-password"
              search={{ action: "set", email }}
              className={buttonVariants({ variant: "outline", size: "sm" })}
            >
              <KeyRound />
              {m.reset_set_title()}
            </Link>
          )}
        </ItemActions>
      </Item>
    </PageSection>
  );
}
