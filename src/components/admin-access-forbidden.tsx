import { Link } from "@tanstack/react-router";
import { ShieldX } from "lucide-react";

import { buttonVariants } from "@/components/ui/button";
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { m } from "@/paraglide/messages";

export function AdminAccessForbidden() {
  return (
    <Empty className="min-h-[50vh] border">
      <EmptyHeader>
        <EmptyMedia variant="icon">
          <ShieldX />
        </EmptyMedia>
        <EmptyTitle>{m.admin_required_title()}</EmptyTitle>
        <EmptyDescription>{m.admin_required_description()}</EmptyDescription>
      </EmptyHeader>
      <EmptyContent>
        <Link to="/profile" className={buttonVariants({ variant: "outline" })}>
          {m.admin_required_back()}
        </Link>
      </EmptyContent>
    </Empty>
  );
}
