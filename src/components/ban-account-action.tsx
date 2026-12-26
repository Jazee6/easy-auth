import { useState } from "react";
import { CircleAlertIcon } from "lucide-react";
import { useForm } from "@tanstack/react-form";
import { useRouter } from "@tanstack/react-router";
import * as v from "valibot";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Alert, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Field, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import {
  BAN_DURATIONS,
  BAN_REASON_PRESETS,
  banReasonSchema,
  formatBanDuration,
  formatBanReason,
  translateBanAccountError,
  type BanDuration,
} from "@/lib/admin-security";
import { banAccount } from "@/lib/admin-server";
import { m } from "@/paraglide/messages";

const CUSTOM_REASON = "custom" as const;
const reasonChoices = [...BAN_REASON_PRESETS, CUSTOM_REASON] as const;

const banFormSchema = v.pipe(
  v.object({
    reasonChoice: v.picklist(reasonChoices),
    customReason: v.string(),
    duration: v.picklist(BAN_DURATIONS),
  }),
  v.forward(
    v.check(
      (input) =>
        input.reasonChoice !== CUSTOM_REASON ||
        v.safeParse(banReasonSchema, input.customReason).success,
      () => m.ban_reason_required(),
    ),
    ["customReason"],
  ),
);

function getReasonLabel(reason: (typeof reasonChoices)[number]): string {
  return reason === CUSTOM_REASON ? m.ban_reason_custom() : formatBanReason(reason);
}

type BanFormValue = v.InferInput<typeof banFormSchema>;

function selectedReason(value: BanFormValue): string {
  return value.reasonChoice === CUSTOM_REASON ? value.customReason.trim() : value.reasonChoice;
}

export function BanAccountAction({
  accountId,
  accountName,
  accountEmail,
  retry = false,
}: {
  accountId: string;
  accountName: string;
  accountEmail: string;
  retry?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const form = useForm({
    defaultValues: {
      reasonChoice: BAN_REASON_PRESETS[0],
      customReason: "",
      duration: "24-hours",
    } as BanFormValue,
    validators: { onSubmit: banFormSchema },
    onSubmit: async ({ value }) => {
      setError(null);
      try {
        await banAccount({
          data: {
            accountId,
            reason: selectedReason(value),
            duration: value.duration,
          },
        });
        toast.add({
          title: m.ban_done(),
          type: "success",
        });
        setOpen(false);
        await router.invalidate();
      } catch (cause) {
        setError(translateBanAccountError(cause));
      }
    },
  });

  function clearSubmissionError() {
    setError(null);
  }

  return (
    <AlertDialog
      open={open}
      onOpenChange={setOpen}
      onOpenChangeComplete={(nextOpen) => {
        if (nextOpen) return;
        form.reset();
        setError(null);
      }}
    >
      <AlertDialogTrigger render={<Button variant={retry ? "outline" : "destructive"} />}>
        {retry ? m.ban_retry() : m.ban_submit()}
      </AlertDialogTrigger>
      <AlertDialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-xl">
        <form
          noValidate
          onSubmit={(event) => {
            event.preventDefault();
            event.stopPropagation();
            void form.handleSubmit();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{retry ? m.ban_retry() : m.ban_title()}</AlertDialogTitle>
            <AlertDialogDescription>
              {m.ban_description({ name: accountName, email: accountEmail })}
            </AlertDialogDescription>
          </AlertDialogHeader>

          <FieldGroup className="mt-5">
            {error && (
              <Alert variant="destructive">
                <CircleAlertIcon />
                <AlertTitle>{error}</AlertTitle>
              </Alert>
            )}

            <form.Field name="reasonChoice">
              {(field) => (
                <Field>
                  <FieldLabel htmlFor="ban-reason">{m.ban_reason()}</FieldLabel>
                  <Select
                    items={Object.fromEntries(
                      reasonChoices.map((reason) => [reason, getReasonLabel(reason)]),
                    )}
                    value={field.state.value}
                    onValueChange={(value) => {
                      clearSubmissionError();
                      if (reasonChoices.includes(value as (typeof reasonChoices)[number])) {
                        field.handleChange(value as (typeof reasonChoices)[number]);
                      }
                    }}
                  >
                    <SelectTrigger id="ban-reason" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {reasonChoices.map((reason) => (
                        <SelectItem key={reason} value={reason}>
                          {getReasonLabel(reason)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError errors={field.state.meta.errors} />
                </Field>
              )}
            </form.Field>

            <form.Subscribe selector={(state) => state.values.reasonChoice}>
              {(reasonChoice) =>
                reasonChoice === CUSTOM_REASON ? (
                  <form.Field name="customReason">
                    {(field) => (
                      <Field data-invalid={field.state.meta.errors.length > 0 || undefined}>
                        <FieldLabel htmlFor="ban-custom-reason">{m.ban_reason_custom()}</FieldLabel>
                        <Textarea
                          id="ban-custom-reason"
                          name={field.name}
                          value={field.state.value}
                          onBlur={field.handleBlur}
                          onChange={(event) => {
                            clearSubmissionError();
                            field.handleChange(event.target.value);
                          }}
                          aria-invalid={field.state.meta.errors.length > 0}
                        />
                        <FieldError errors={field.state.meta.errors} />
                      </Field>
                    )}
                  </form.Field>
                ) : null
              }
            </form.Subscribe>

            <form.Field name="duration">
              {(field) => (
                <Field>
                  <FieldLabel htmlFor="ban-duration">{m.ban_duration()}</FieldLabel>
                  <Select
                    items={Object.fromEntries(
                      BAN_DURATIONS.map((duration) => [duration, formatBanDuration(duration)]),
                    )}
                    value={field.state.value}
                    onValueChange={(value) => {
                      clearSubmissionError();
                      if (BAN_DURATIONS.includes(value as BanDuration)) {
                        field.handleChange(value as BanDuration);
                      }
                    }}
                  >
                    <SelectTrigger id="ban-duration" className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {BAN_DURATIONS.map((duration) => (
                        <SelectItem key={duration} value={duration}>
                          {formatBanDuration(duration)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FieldError errors={field.state.meta.errors} />
                </Field>
              )}
            </form.Field>
          </FieldGroup>

          <AlertDialogFooter className="mt-6">
            <form.Subscribe selector={(state) => state.isSubmitting}>
              {(isSubmitting) => (
                <>
                  <AlertDialogCancel type="button" disabled={isSubmitting}>
                    {m.action_cancel()}
                  </AlertDialogCancel>
                  <AlertDialogAction
                    type="submit"
                    variant="destructive"
                    loading={isSubmitting}
                    disabled={isSubmitting}
                  >
                    {retry ? m.ban_retry() : m.ban_submit()}
                  </AlertDialogAction>
                </>
              )}
            </form.Subscribe>
          </AlertDialogFooter>
        </form>
      </AlertDialogContent>
    </AlertDialog>
  );
}
