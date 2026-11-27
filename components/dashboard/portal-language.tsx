"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Languages } from "lucide-react";

import {
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from "@/components/ui/dropdown-menu";
import { apiClient } from "@/lib/api/client";
import { fetchSession, useSession } from "@/lib/auth/use-session";
import { LOCALES, LOCALE_NAMES, type Locale, isLocale, localeDirection } from "@/lib/i18n/config";
import { usePortalT } from "@/lib/i18n/portal-client";

/**
 * Re-renders the portal when the profile's language (from /bff/auth/session,
 * which also updates the cookie the layout reads) differs from the one on
 * screen: the user changed it on another device, or a different user signed
 * in on this browser. Once per language, so a cookie that didn't stick can't
 * loop.
 */
export function PortalLanguageSync() {
  const router = useRouter();
  const { locale } = usePortalT();
  const { session } = useSession();
  const refreshedFor = useRef<Locale | null>(null);
  const wanted = session?.preferredLanguage;

  useEffect(() => {
    if (!wanted || wanted === locale || refreshedFor.current === wanted) return;
    refreshedFor.current = wanted;
    router.refresh();
  }, [wanted, locale, router]);

  return null;
}

/**
 * The language list in the user menu. Saves the choice to the profile
 * (PATCH /me preferredLanguage, RR 25.6); the BFF sets the cookie and the
 * page re-renders in the new language and direction.
 */
export function PortalLanguageMenu({ onChanged }: { onChanged?: () => void }) {
  const router = useRouter();
  const { locale, t, errorText } = usePortalT();
  const [saving, setSaving] = useState<Locale | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function choose(value: string) {
    if (!isLocale(value) || value === locale || saving) return;
    setSaving(value);
    setError(null);
    try {
      await apiClient("/bff/auth/me", { method: "PATCH", body: JSON.stringify({ preferredLanguage: value }) });
      void fetchSession({ force: true });
      router.refresh();
      onChanged?.();
    } catch (saveError) {
      setError(errorText(saveError, t.language.failed));
    } finally {
      setSaving(null);
    }
  }

  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Languages />
        {t.language.label}
        <span lang={locale} className="ms-auto text-xs text-muted-foreground">
          {LOCALE_NAMES[locale]}
        </span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="min-w-44">
        <DropdownMenuLabel className="text-xs font-medium text-muted-foreground">{t.language.choose}</DropdownMenuLabel>
        <DropdownMenuRadioGroup value={saving ?? locale} onValueChange={(value) => void choose(value)}>
          {LOCALES.map((option) => (
            <DropdownMenuRadioItem
              key={option}
              value={option}
              disabled={saving !== null}
              // Keep the menu open while saving, so a failure can be shown here.
              onSelect={(event) => event.preventDefault()}
            >
              <span lang={option} dir={localeDirection(option)}>
                {LOCALE_NAMES[option]}
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
        {error ? (
          <p role="alert" className="max-w-56 px-2 py-1.5 text-xs text-rose-700">
            {error}
          </p>
        ) : null}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}
