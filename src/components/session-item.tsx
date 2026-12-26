import type { ReactNode } from "react";
import { MonitorSmartphoneIcon } from "lucide-react";

import { LocalDateTime } from "@/components/local-date-time";
import { RichMessage } from "@/components/rich-message";
import { Item, ItemActions, ItemContent, ItemMedia, ItemTitle } from "@/components/ui/item";
import type { SafeAccountSession } from "@/lib/admin-sessions";
import { m } from "@/paraglide/messages";

export function getSessionDeviceName(session: SafeAccountSession): string {
  return m.session_device({ browser: session.browser, system: session.operatingSystem });
}

/** One signed-in device, shown the same way to its owner and to an administrator. */
export function SessionItem({
  session,
  badge,
  action,
}: {
  session: SafeAccountSession;
  badge?: ReactNode;
  action?: ReactNode;
}) {
  return (
    <Item variant="outline">
      <ItemMedia variant="icon">
        <MonitorSmartphoneIcon />
      </ItemMedia>
      <ItemContent>
        <ItemTitle>
          {getSessionDeviceName(session)}
          {badge}
        </ItemTitle>
        <div className="flex flex-wrap gap-x-3 gap-y-1 text-muted-foreground">
          <span className="break-all">{session.ipAddress}</span>
          <span>
            <RichMessage
              parts={m.session_last_active.parts()}
              tags={{ date: () => <LocalDateTime value={session.updatedAt} /> }}
            />
          </span>
          <span>
            <RichMessage
              parts={m.session_expires.parts()}
              tags={{ date: () => <LocalDateTime value={session.expiresAt} format="date" /> }}
            />
          </span>
        </div>
      </ItemContent>
      {action && <ItemActions>{action}</ItemActions>}
    </Item>
  );
}
