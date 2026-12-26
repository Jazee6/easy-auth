import { useNavigate } from "@tanstack/react-router";
import { CalendarRange } from "lucide-react";
import { useState } from "react";
import type { DateRange } from "react-day-picker";
import { enUS, zhCN } from "react-day-picker/locale";

import { ActivityPage } from "@/components/activity-page";
import { ClearFiltersButton, FilterSelect, SearchForm } from "@/components/list-filters";
import { LocalDateTime } from "@/components/local-date-time";
import { PageNavigation } from "@/components/page-navigation";
import { SecurityActivityTable } from "@/components/security-activity-table";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  formatSecurityActivityAction,
  SECURITY_ACTIVITY_ACTIONS,
  type SecurityActivityAction,
  type SecurityActivityListResult,
  type SecurityActivitySearch,
} from "@/lib/admin-security";
import { m } from "@/paraglide/messages";
import { getLocale } from "@/paraglide/runtime";

const calendarLocales = { en: enUS, zh: zhCN };

function getActionOptions() {
  return Object.fromEntries(
    SECURITY_ACTIVITY_ACTIONS.map((action) => [action, formatSecurityActivityAction(action)]),
  ) as Record<SecurityActivityAction, string>;
}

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
  return value === undefined ? (
    m.security_activity_bound_any()
  ) : (
    <LocalDateTime value={value} format="date" />
  );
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
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={
          <Button
            variant="outline"
            className="flex-1 justify-start font-normal sm:flex-none"
            aria-label={m.security_activity_date()}
          >
            <CalendarRange />
            {start === undefined && end === undefined ? (
              m.security_activity_date_any()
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
          locale={calendarLocales[getLocale()]}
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
            {m.security_activity_date_clear()}
          </Button>
          <Button
            size="sm"
            onClick={() => {
              onApply(rangeToSearch(range));
              setOpen(false);
            }}
          >
            {m.security_activity_date_apply()}
          </Button>
        </div>
      </PopoverContent>
    </Popover>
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
  const updateSearch = (change: Partial<SecurityActivitySearch>) =>
    navigate({ search: { ...search, ...change, page: change.page ?? 1 } });
  const isFiltered =
    search.q || search.action || search.start !== undefined || search.end !== undefined;

  return (
    <ActivityPage>
      <div className="flex flex-col gap-4">
        <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
          <SearchForm
            label={m.security_activity_search()}
            value={search.q}
            onSearch={(q) => updateSearch({ q })}
          />
          <div className="flex flex-wrap gap-2">
            <FilterSelect
              label={m.column_action()}
              allLabel={m.security_activity_action_all()}
              options={getActionOptions()}
              value={search.action}
              onChange={(action) => updateSearch({ action })}
            />
            <DateRangeFilter
              key={`${search.start ?? ""}:${search.end ?? ""}`}
              start={search.start}
              end={search.end}
              onApply={({ start, end }) => updateSearch({ start, end })}
            />
            {isFiltered && (
              <ClearFiltersButton onClick={() => navigate({ search: { q: "", page: 1 } })} />
            )}
          </div>
        </div>
        <p className="text-sm text-muted-foreground">{m.list_total({ count: result.total })}</p>
        <SecurityActivityTable activity={result.activity} global />
      </div>

      <PageNavigation
        page={result.page}
        totalPages={result.totalPages}
        linkTo={(page) => ({ to: "/admin/security-activity", search: { ...search, page } })}
      />
    </ActivityPage>
  );
}
