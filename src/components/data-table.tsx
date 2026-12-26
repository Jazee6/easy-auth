import type { ReactNode } from "react";
import { Inbox } from "lucide-react";

import { tableFeatures, useTable, type ColumnDef, type RowData } from "@tanstack/react-table";

import {
  Empty,
  EmptyDescription,
  EmptyHeader,
  EmptyMedia,
  EmptyTitle,
} from "@/components/ui/empty";
import { cn } from "@/lib/utils";
import { m } from "@/paraglide/messages";

const features = tableFeatures({});
export type DataTableColumnDef<TData extends RowData> = ColumnDef<typeof features, TData, unknown>;

const stickyActionsClasses = "sticky right-0 z-10 bg-inherit";

export function DataTable<TData extends RowData>({
  data,
  columns,
  getRowId,
  sorted,
  emptyMessage = m.table_empty(),
  emptyDescription,
  renderListItem,
}: {
  data: TData[];
  columns: DataTableColumnDef<TData>[];
  /** Keeps row state, such as an open dialog, attached to its record when rows shift. */
  getRowId: (row: TData) => string;
  /** The column the server sorted by, announced through aria-sort. */
  sorted?: { columnId: string; direction: "asc" | "desc" };
  emptyMessage?: string;
  emptyDescription?: string;
  /** Replaces the table with a list on small screens, where columns would be cut off. */
  renderListItem?: (row: TData) => ReactNode;
}) {
  const table = useTable({ data, columns, features, getRowId });
  return (
    <div className="overflow-hidden rounded-lg border bg-card">
      {renderListItem && data.length > 0 && (
        <ul className="divide-y md:hidden">
          {data.map((row) => (
            <li key={getRowId(row)}>{renderListItem(row)}</li>
          ))}
        </ul>
      )}
      <div className={cn("overflow-x-auto", renderListItem && data.length > 0 && "max-md:hidden")}>
        <table className="w-full text-left text-sm">
          <thead className="border-b text-xs text-muted-foreground">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id} className="bg-muted">
                {group.headers.map((header) => (
                  <th
                    key={header.id}
                    aria-sort={
                      sorted?.columnId === header.column.id
                        ? sorted.direction === "asc"
                          ? "ascending"
                          : "descending"
                        : undefined
                    }
                    className={cn(
                      "px-4 py-2 align-middle font-medium",
                      header.column.id === "actions" && cn("px-2", stickyActionsClasses),
                    )}
                  >
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </th>
                ))}
              </tr>
            ))}
          </thead>
          <tbody>
            {table.getRowModel().rows.length ? (
              table.getRowModel().rows.map((row) => (
                <tr
                  key={row.id}
                  className="border-b bg-card transition-colors last:border-0 hover:bg-muted"
                >
                  {row.getAllCells().map((cell) => (
                    <td
                      key={cell.id}
                      className={cn(
                        "px-4 py-3 align-middle",
                        cell.column.id === "actions" && cn("px-2", stickyActionsClasses),
                      )}
                    >
                      <table.FlexRender cell={cell} />
                    </td>
                  ))}
                </tr>
              ))
            ) : (
              <tr>
                <td className="align-middle" colSpan={columns.length}>
                  <Empty>
                    <EmptyHeader>
                      <EmptyMedia variant="icon">
                        <Inbox />
                      </EmptyMedia>
                      <EmptyTitle>{emptyMessage}</EmptyTitle>
                      {emptyDescription && <EmptyDescription>{emptyDescription}</EmptyDescription>}
                    </EmptyHeader>
                  </Empty>
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
