import { useState } from "react";
import {
  CircleCheck,
  CircleOff,
  Clipboard,
  Ellipsis,
  Eye,
  Pencil,
  RotateCcw,
  Trash2,
  UsersRound,
} from "lucide-react";

import { OAuthClientDialog, type OAuthClientDialogClient } from "@/components/oauth-client-dialog";
import {
  OAuthClientActivitySheet,
  RotateOAuthClientSecretDialog,
} from "@/components/oauth-client-activity";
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
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { toast } from "@/components/ui/toast";
import { deleteOAuthClient, setOAuthClientDisabled } from "@/lib/oauth-server";
import { getOAuthManagementActionError } from "@/lib/oauth-policy";
import { Link, useRouter } from "@tanstack/react-router";
import { m } from "@/paraglide/messages";

export function OAuthClientActions({ client }: { client: OAuthClientDialogClient }) {
  const router = useRouter();
  const [pending, setPending] = useState<"status" | "delete" | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [activityOpen, setActivityOpen] = useState(false);
  const [rotateOpen, setRotateOpen] = useState(false);
  const [statusConfirmOpen, setStatusConfirmOpen] = useState(false);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);

  const isConfidential = client.tokenEndpointAuthMethod !== "none";
  const isDisabled = Boolean(client.disabled);
  const name = client.name || m.client_unnamed();

  const changeStatus = async (disabled: boolean) => {
    setPending("status");
    try {
      await setOAuthClientDisabled({ data: { clientId: client.clientId, disabled } });
      toast.add({
        title: disabled ? m.client_disabled_toast() : m.client_enabled_toast(),
        description: disabled ? m.client_disabled_description() : m.client_enabled_description(),
        type: "success",
      });
      setStatusConfirmOpen(false);
      await router.invalidate();
    } catch (cause) {
      toast.add({
        title: getOAuthManagementActionError("status", cause),
        type: "error",
      });
    } finally {
      setPending(null);
    }
  };

  const enable = () => void changeStatus(false);

  const remove = async () => {
    setPending("delete");
    try {
      await deleteOAuthClient({ data: { clientId: client.clientId } });
      toast.add({
        title: m.client_deleted_toast(),
        type: "success",
      });
      setDeleteConfirmOpen(false);
      await router.invalidate();
    } catch (cause) {
      toast.add({
        title: getOAuthManagementActionError("delete", cause),
        type: "error",
      });
    } finally {
      setPending(null);
    }
  };

  const copyClientId = async () => {
    try {
      await navigator.clipboard.writeText(client.clientId);
      toast.add({
        title: m.copy_done({ label: m.client_id() }),
        type: "success",
      });
    } catch {
      toast.add({
        title: m.copy_failed({ label: m.client_id() }),
        description: m.copy_failed_hint(),
        type: "error",
      });
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={pending !== null}
          render={
            <Button
              variant="ghost"
              size="icon-sm"
              loading={pending !== null}
              aria-label={m.client_actions({ name })}
            />
          }
        >
          <Ellipsis />
        </DropdownMenuTrigger>
        <DropdownMenuContent className="min-w-44 whitespace-nowrap" align="end">
          <DropdownMenuItem onClick={() => void copyClientId()}>
            <Clipboard />
            {m.copy_label({ label: m.client_id() })}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setEditOpen(true)}>
            <Pencil />
            {m.client_edit()}
          </DropdownMenuItem>
          <DropdownMenuItem
            render={
              <Link
                to="/admin/clients/$clientId/access"
                params={{ clientId: client.clientId }}
                search={{ page: 1 }}
              />
            }
          >
            <UsersRound />
            {m.client_manage_access()}
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => setActivityOpen(true)}>
            <Eye />
            {m.client_view_activity()}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          {isDisabled ? (
            <DropdownMenuItem onClick={enable}>
              <CircleCheck />
              {m.client_enable()}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem onClick={() => setStatusConfirmOpen(true)}>
              <CircleOff />
              {m.client_disable()}
            </DropdownMenuItem>
          )}
          {isConfidential && (
            <DropdownMenuItem onClick={() => setRotateOpen(true)}>
              <RotateCcw />
              {m.client_rotate()}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          <DropdownMenuItem variant="destructive" onClick={() => setDeleteConfirmOpen(true)}>
            <Trash2 />
            {m.client_delete()}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <OAuthClientDialog client={client} open={editOpen} onOpenChange={setEditOpen} />
      <OAuthClientActivitySheet
        client={client}
        open={activityOpen}
        onOpenChange={setActivityOpen}
      />
      {isConfidential && (
        <RotateOAuthClientSecretDialog
          client={client}
          open={rotateOpen}
          onOpenChange={setRotateOpen}
        />
      )}
      <ClientActionDialog
        open={statusConfirmOpen}
        onOpenChange={setStatusConfirmOpen}
        title={m.client_disable_title({ name })}
        description={m.client_disable_description()}
        actionLabel={m.client_disable()}
        pending={pending === "status"}
        onConfirm={() => changeStatus(true)}
      />
      <ClientActionDialog
        open={deleteConfirmOpen}
        onOpenChange={setDeleteConfirmOpen}
        title={m.client_delete_title({ name })}
        description={m.client_delete_description()}
        actionLabel={m.client_delete_submit()}
        destructive
        pending={pending === "delete"}
        onConfirm={remove}
      />
    </>
  );
}

function ClientActionDialog({
  open,
  onOpenChange,
  title,
  description,
  actionLabel,
  destructive = false,
  pending,
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  actionLabel: string;
  destructive?: boolean;
  pending: boolean;
  onConfirm: () => Promise<void>;
}) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>{m.action_cancel()}</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? "destructive" : "default"}
            loading={pending}
            disabled={pending}
            onClick={() => void onConfirm()}
          >
            {actionLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
