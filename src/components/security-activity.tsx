import { useNavigate, useRouterState } from "@tanstack/react-router";
import { CalendarRange, Search, X } from "lucide-react";
import { useState } from "react";
import type { DateRange } from "react-day-picker";

import { LocalDateTime } from "@/components/local-date-time";
import { PageHeader } from "@/components/page-header";
import { PageNavigation } from "@/components/page-navigation";
import { SecurityActivityTable } from "@/components/security-activity-table";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import {
  SECURITY_ACTIVITY_ACTION_LABELS,
  SECURITY_ACTIVITY_ACTIONS,
  type SecurityActivityAction,
  type SecurityActivityListResult,
  type SecurityActivitySearch,
} from "@/lib/admin-security";

interface TimeRange {
  start?: number;
  end?: number;
}

/** Calendar days are picked in the viewer's time zone; the end bound is the next midnight. */
function rangeToSearch(range?: DateRange): TimeRange {
  const { from, to } = range ?? {};
  return {
    start: from && new Date(from.getFullYear(), from.getMonth(), from.getDate()).getTime(),
    end: to && new Date(to.getFullYear(), to.getMonth(), to.getDate() + 1).getTime(),
  };
}

function RangeBound({ value }: { value?: number }) {
  return value === undefined ? "Any" : <LocalDateTime value={value} format="date" />;
}

function DateRangeFilter({
  start,
  end,
  onApply,
}: {
  start?: number;
  end?: number;
  onApply: (range: TimeRange) => void;
}) {
  // The end bound is exclusive, so the day to show is the one just before it.
  const lastIncluded = end === undefined ? undefined : end - 1;
  const [open, setOpen] = useState(false);
  const [range, setRange] = useState<DateRange | undefined>({
    from: start === undefined ? undefined : new Date(start),
    to: lastIncluded === undefined ? undefined : new Date(lastIncluded),
  });

  return (
    <Field className="w-full lg:w-auto">
      <FieldLabel htmlFor="security-date-range">Date range</FieldLabel>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          id="security-date-range"
          render={
            <Button variant="outline" className="w-full justify-start font-normal lg:w-64">
              <CalendarRange />
              {start === undefined && end === undefined ? (
                "Any date"
              ) : (
                <span>
                  <RangeBound value={start} /> – <RangeBound value={lastIncluded} />
                </span>
              )}
            </Button>
          }
        />
        <PopoverContent align="end" className="w-auto gap-3 p-3">
          <Calendar
            mode="range"
            selected={range}
            onSelect={setRange}
            defaultMonth={range?.from ?? range?.to}
            numberOfMonths={1}
          />
          <div className="flex justify-end gap-2 border-t pt-3">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => {
                setRange(undefined);
                onApply({});
                setOpen(false);
              }}
            >
              Clear
            </Button>
            <Button
              size="sm"
              onClick={() => {
                onApply(rangeToSearch(range));
                setOpen(false);
              }}
            >
              Apply
            </Button>
          </div>
        </PopoverContent>
      </Popover>
    </Field>
  );
}

export function SecurityActivity({
  result,
  search,
}: {
  result: SecurityActivityListResult;
  search: SecurityActivitySearch;
}) {
  const navigate = useNavigate({ from: "/admin/security-activity/" });
  const searching = useRouterState({ select: (state) => state.isLoading });
  const updateSearch = (change: Partial<SecurityActivitySearch>) =>
    navigate({ search: { ...search, ...change, page: change.page ?? 1 } });
  const clearFilters = () => navigate({ search: { q: "", page: 1 } });

  return (
    <div className="w-full max-w-7xl flex flex-col gap-6">
      <PageHeader
        title="Security activity"
        description="Best-effort operational history for Standard Account security actions."
      />

      <div className="flex flex-col gap-3 lg:flex-row lg:items-end">
        <form
          noValidate
          id="security-activity-search-form"
          className="min-w-0 flex-1"
          onSubmit={(event) => {
            event.preventDefault();
            const value = new FormData(event.currentTarget).get("q");
            updateSearch({ q: typeof value === "string" ? value.trim() : "" });
          }}
        >
          <Field className="min-w-0 flex-1">
            <FieldLabel htmlFor="security-identity-search">Identity</FieldLabel>
            <Input
              key={search.q}
              id="security-identity-search"
              name="q"
              type="search"
              defaultValue={search.q}
              placeholder="Actor or target name/email"
            />
          </Field>
        </form>

        <Field className="w-full lg:w-auto">
          <FieldLabel id="security-action-label">Action</FieldLabel>
          <Select
            value={search.action ?? "all"}
            onValueChange={(value) =>
              updateSearch({
                action: value === "all" ? undefined : (value as SecurityActivityAction),
              })
            }
          >
            <SelectTrigger className="w-full lg:w-52" aria-labelledby="security-action-label">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All actions</SelectItem>
              {SECURITY_ACTIVITY_ACTIONS.map((action) => (
                <SelectItem key={action} value={action}>
                  {SECURITY_ACTIVITY_ACTION_LABELS[action]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>

        <DateRangeFilter
          key={`${search.start ?? ""}:${search.end ?? ""}`}
          start={search.start}
          end={search.end}
          onApply={({ start, end }) => updateSearch({ start, end })}
        />

        <Button
          type="submit"
          form="security-activity-search-form"
          disabled={searching}
          className="w-full lg:w-auto"
        >
          {searching ? <Spinner /> : <Search />}
          Search
        </Button>

        {(search.q || search.action || search.start !== undefined || search.end !== undefined) && (
          <Button variant="ghost" onClick={clearFilters} className="w-full lg:w-auto">
            <X />
            Clear
          </Button>
        )}
      </div>

      <p className="text-sm text-muted-foreground">
        {result.total} {result.total === 1 ? "record" : "records"}
      </p>
      <SecurityActivityTable activity={result.activity} global />

      <PageNavigation
        page={result.page}
        totalPages={result.totalPages}
        linkTo={(page) => ({ to: "/admin/security-activity", search: { ...search, page } })}
      />
    </div>
  );
}
