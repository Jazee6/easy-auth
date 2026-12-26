import { useHydrated } from "@/hooks/use-hydrated";
import { htmlLang } from "@/lib/interface-language";
import { getLocale } from "@/paraglide/runtime";

const formats = {
  date: { dateStyle: "medium" },
  medium: { dateStyle: "medium", timeStyle: "short" },
  long: { dateStyle: "long", timeStyle: "short" },
} satisfies Record<string, Intl.DateTimeFormatOptions>;

export type LocalDateTimeStyle = keyof typeof formats;

/**
 * Renders a timestamp in the viewer's time zone. The server cannot know that
 * zone, so the text is filled in after hydration to avoid a mismatch.
 */
export function LocalDateTime({
  value,
  format = "medium",
}: {
  value: Date | number | string;
  format?: LocalDateTimeStyle;
}) {
  const hydrated = useHydrated();
  const date = new Date(value);
  return (
    <time dateTime={date.toISOString()}>
      {hydrated
        ? new Intl.DateTimeFormat(htmlLang[getLocale()], formats[format]).format(date)
        : null}
    </time>
  );
}
