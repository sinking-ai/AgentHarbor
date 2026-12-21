import { nativeLanguageName, SYSTEM_LANGUAGE } from "@t3tools/client-runtime/locales";
import { useGT } from "gt-react";
import { CheckIcon, GlobeIcon } from "lucide-react";
import { useState } from "react";

import { persistClientSettingsUpdate, useClientSettings } from "../../hooks/useSettings";
import { SUPPORTED_LOCALES, resolveWebLocaleSelection } from "../../i18n/locales";
import { whenLocaleReady } from "../../i18n/runtime";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";

export function WelcomeLanguage({ onContinue }: { readonly onContinue: () => void }) {
  const gt = useGT();
  const saved = useClientSettings((settings) => settings.language);
  const selected = SUPPORTED_LOCALES.includes(saved) ? saved : SYSTEM_LANGUAGE;
  const system = resolveWebLocaleSelection(SYSTEM_LANGUAGE, navigator.languages).catalogLocale;
  const [pending, setPending] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  async function choose(language: string) {
    setFailed(false);
    setPending(language);
    try {
      await persistClientSettingsUpdate((current) => ({ ...current, language }));
      await whenLocaleReady();
    } catch {
      setFailed(true);
    } finally {
      setPending(null);
    }
  }

  return (
    <>
      <fieldset
        className="grid grid-cols-1 gap-2 min-[420px]:grid-cols-2"
        aria-busy={pending !== null}
      >
        <legend className="sr-only">{gt("Language")}</legend>
        {[SYSTEM_LANGUAGE, ...SUPPORTED_LOCALES].map((language) => {
          const active = (pending ?? selected) === language;
          const automatic = language === SYSTEM_LANGUAGE;
          return (
            <label
              key={language}
              className={cn(
                "flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border px-3 py-2 text-sm font-medium transition-colors has-focus-visible:ring-2 has-focus-visible:ring-inset has-focus-visible:ring-ring",
                automatic && "col-span-full",
                active
                  ? "border-primary bg-primary/5 text-primary"
                  : "border-border hover:bg-muted",
              )}
            >
              <input
                className="sr-only"
                type="radio"
                name="welcome-language"
                value={language}
                checked={active}
                aria-disabled={pending !== null}
                onChange={() => {
                  if (pending === null) void choose(language);
                }}
              />
              {automatic ? (
                <>
                  <GlobeIcon className="size-4" />
                  {gt("System default")}
                  <span className="text-muted-foreground" lang={system}>
                    {nativeLanguageName(system)}
                  </span>
                </>
              ) : (
                <span lang={language}>{nativeLanguageName(language)}</span>
              )}
              {active ? <CheckIcon aria-hidden className="ml-auto size-4" /> : null}
            </label>
          );
        })}
      </fieldset>
      {failed ? (
        <p role="alert" className="mt-3 text-sm text-destructive">
          {gt("Your settings could not be saved. Try again.")}
        </p>
      ) : null}
      <div className="mt-6 flex justify-end">
        <Button disabled={pending !== null} onClick={onContinue}>
          {gt("Continue")}
        </Button>
      </div>
    </>
  );
}
