import { Link, type LinkProps } from "@tanstack/react-router";

import { buttonVariants } from "@/components/ui/button";
import {
  Pagination,
  PaginationContent,
  PaginationEllipsis,
  PaginationItem,
} from "@/components/ui/pagination";
import { getPaginationItems } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages";

/** Page links for a URL-paginated list; renders nothing for a single page. */
export function PageNavigation({
  page,
  totalPages,
  linkTo,
}: {
  page: number;
  totalPages: number;
  linkTo: (page: number) => Pick<LinkProps, "to" | "params" | "search">;
}) {
  if (totalPages <= 1) return null;

  const step = (label: string, target: number) => {
    const disabled = target < 1 || target > totalPages;
    return (
      <PaginationItem>
        <Link
          {...linkTo(disabled ? page : target)}
          disabled={disabled}
          className={cn(
            buttonVariants({ variant: "ghost" }),
            disabled && "pointer-events-none opacity-50",
          )}
        >
          {label}
        </Link>
      </PaginationItem>
    );
  };

  return (
    <Pagination>
      <PaginationContent>
        {step(m.action_previous(), page - 1)}
        {getPaginationItems(page, totalPages).map((item) => (
          <PaginationItem key={item}>
            {typeof item === "number" ? (
              <Link
                {...linkTo(item)}
                aria-current={item === page ? "page" : undefined}
                className={buttonVariants({
                  variant: item === page ? "outline" : "ghost",
                  size: "icon",
                })}
              >
                {item}
              </Link>
            ) : (
              <PaginationEllipsis />
            )}
          </PaginationItem>
        ))}
        {step(m.action_next(), page + 1)}
      </PaginationContent>
    </Pagination>
  );
}
