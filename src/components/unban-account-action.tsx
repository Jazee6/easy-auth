import { useRouter } from "@tanstack/react-router";

import { ConfirmActionDialog } from "@/components/confirm-action-dialog";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { translateUnbanAccountError } from "@/lib/admin-security";
import { unbanAccount } from "@/lib/admin-server";
import { m } from "@/paraglide/messages";

export function UnbanAccountAction({
  accountId,
  accountName,
  accountEmail,
}: {
  accountId: string;
  accountName: string;
  accountEmail: string;
}) {
  const router = useRouter();
  return (
    <ConfirmActionDialog
      trigger={<Button variant="outline">{m.unban_submit()}</Button>}
      title={m.unban_title()}
      description={m.unban_description({ name: accountName, email: accountEmail })}
      confirmLabel={m.unban_submit()}
      confirmVariant="default"
      getErrorMessage={translateUnbanAccountError}
      onConfirm={async () => {
        await unbanAccount({ data: { accountId } });
        toast.add({ title: m.unban_done(), type: "success" });
        void router.invalidate();
      }}
    />
  );
}
