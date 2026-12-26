import * as React from "react";
import { CircleAlertIcon } from "lucide-react";

import { Alert, AlertTitle } from "@/components/ui/alert";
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
import { m } from "@/paraglide/messages";

/**
 * Confirms an action with consequences. It stays open while the action runs and shows a
 * failure inside the dialog, so the outcome is never hidden behind it.
 */
export function ConfirmActionDialog({
  trigger,
  title,
  description,
  children,
  confirmLabel,
  confirmVariant = "destructive",
  onConfirm,
  getErrorMessage,
  renderErrorFooter,
}: {
  trigger: React.ReactElement;
  title: React.ReactNode;
  description: React.ReactNode;
  children?: React.ReactNode;
  confirmLabel: string;
  /** Use "default" for an action that takes nothing away. */
  confirmVariant?: "default" | "destructive";
  /** Resolves once the action succeeded; the dialog then closes. */
  onConfirm: () => Promise<void>;
  getErrorMessage: (cause: unknown) => string;
  /** Replaces the footer when retrying cannot help, e.g. a fresh sign-in is required. */
  renderErrorFooter?: (
    cause: unknown,
    showMessage: (message: string) => void,
  ) => React.ReactNode | null;
}) {
  const [open, setOpen] = React.useState(false);
  const [pending, setPending] = React.useState(false);
  const [failure, setFailure] = React.useState<{ cause: unknown; message: string } | null>(null);

  const confirm = async () => {
    setPending(true);
    setFailure(null);
    try {
      await onConfirm();
      setOpen(false);
    } catch (cause) {
      setFailure({ cause, message: getErrorMessage(cause) });
    } finally {
      setPending(false);
    }
  };

  const errorFooter =
    failure &&
    renderErrorFooter?.(failure.cause, (message) => setFailure({ cause: failure.cause, message }));

  return (
    <AlertDialog
      open={open}
      onOpenChange={(nextOpen) => {
        if (!pending) setOpen(nextOpen);
      }}
      onOpenChangeComplete={(nextOpen) => {
        if (!nextOpen) setFailure(null);
      }}
    >
      <AlertDialogTrigger render={trigger} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        {failure && (
          <Alert variant="destructive">
            <CircleAlertIcon />
            <AlertTitle>{failure.message}</AlertTitle>
          </Alert>
        )}
        {children}
        {errorFooter || (
          <AlertDialogFooter>
            <AlertDialogCancel disabled={pending}>{m.action_cancel()}</AlertDialogCancel>
            <AlertDialogAction
              variant={confirmVariant}
              loading={pending}
              disabled={pending}
              onClick={() => void confirm()}
            >
              {confirmLabel}
            </AlertDialogAction>
          </AlertDialogFooter>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}
