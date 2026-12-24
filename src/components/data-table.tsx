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

const features = tableFeatures({});
export type DataTableColumnDef<TData extends RowData> = ColumnDef<typeof features, TData, unknown>;

const stickyActionsClasses = "sticky right-0 z-10 bg-background";

export function DataTable<TData extends RowData>({
  data,
  columns,
  getRowId,
  sorted,
  emptyMessage = "No results.",
  emptyDescription,
}: {
  data: TData[];
  columns: DataTableColumnDef<TData>[];
  /** Keeps row state, such as an open dialog, attached to its record when rows shift. */
  getRowId: (row: TData) => string;
  /** The column the server sorted by, announced through aria-sort. */
  sorted?: { columnId: string; direction: "asc" | "desc" };
  emptyMessage?: string;
  emptyDescription?: string;
}) {
  const table = useTable({ data, columns, features, getRowId });
  return (
    <div className="rounded-md border">
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead className="border-b text-muted-foreground">
            {table.getHeaderGroups().map((group) => (
              <tr key={group.id}>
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
                <tr key={row.id} className="border-b last:border-0">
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
