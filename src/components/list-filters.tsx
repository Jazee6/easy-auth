import { useRouterState } from "@tanstack/react-router";
import { SearchIcon, XIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { m } from "@/paraglide/messages";

export function SearchForm({
  label,
  value,
  onSearch,
}: {
  label: string;
  value: string;
  onSearch: (value: string) => void;
}) {
  const searching = useRouterState({ select: (state) => state.isLoading });
  return (
    <form
      role="search"
      className="min-w-0 flex-1"
      onSubmit={(event) => {
        event.preventDefault();
        const query = new FormData(event.currentTarget).get("q");
        onSearch(typeof query === "string" ? query.trim() : "");
      }}
    >
      <InputGroup>
        <InputGroupAddon>{searching ? <Spinner /> : <SearchIcon />}</InputGroupAddon>
        <InputGroupInput
          key={value}
          name="q"
          type="search"
          enterKeyHint="search"
          defaultValue={value}
          aria-label={label}
          placeholder={label}
        />
      </InputGroup>
    </form>
  );
}

const ALL = "all";

/** A filter whose first choice, "all", means that the filter is off. */
export function FilterSelect<Value extends string>({
  label,
  allLabel,
  options,
  value,
  onChange,
}: {
  label: string;
  allLabel: string;
  options: Record<Value, string>;
  value: Value | undefined;
  onChange: (value: Value | undefined) => void;
}) {
  const items: Record<string, string> = { [ALL]: allLabel, ...options };
  return (
    <Select
      items={items}
      value={value ?? ALL}
      onValueChange={(next) =>
        onChange(next === ALL || next === null ? undefined : (next as Value))
      }
    >
      <SelectTrigger className="flex-1 sm:w-40 sm:flex-none" aria-label={label}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {Object.entries(items).map(([key, text]) => (
          <SelectItem key={key} value={key}>
            {text}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

export function ClearFiltersButton({ onClick }: { onClick: () => void }) {
  return (
    <Button variant="ghost" size="icon" aria-label={m.filter_clear()} onClick={onClick}>
      <XIcon />
    </Button>
  );
}
