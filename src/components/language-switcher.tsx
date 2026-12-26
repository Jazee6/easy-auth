import { LanguagesIcon } from "lucide-react";

import { Button } from "@/components/ui/button";
import { htmlLang, languageNames } from "@/lib/interface-language";
import { m } from "@/paraglide/messages";
import { getLocale, setLocale } from "@/paraglide/runtime";

/** Offers the other language by its own name and remembers the choice in this browser. */
export function LanguageSwitcher() {
  const next = getLocale() === "en" ? "zh" : "en";

  return (
    <Button
      variant="ghost"
      lang={htmlLang[next]}
      aria-label={m.language_switch({ language: languageNames[next] }, { locale: next })}
      onClick={() => void setLocale(next)}
    >
      <LanguagesIcon />
      {languageNames[next]}
    </Button>
  );
}
