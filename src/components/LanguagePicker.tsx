"use client";

import { setLang as saveLang, t, useLang } from "@/lib/i18n";

/**
 * A device preference, not account data, so guests can change it too. Only the
 * shell is translated; the kitchen journal stays in English until review.
 */
export default function LanguagePicker() {
  const lang = useLang();

  return (
    <section className="border-t border-line py-5" aria-labelledby="language-heading">
      <h2 id="language-heading" className="text-base font-bold">
        {t("language", lang)}
      </h2>
      <p className="mt-0.5 text-sm text-mute">
        Navigation, account and offline labels switch here. The kitchen journal stays
        in English until a native speaker reviews it.
      </p>
      <fieldset className="mt-3">
        <legend className="sr-only">{t("language", lang)}</legend>
        <div className="flex flex-wrap gap-2">
          {([
            ["en", t("english", lang)],
            ["tl", t("tagalog", lang)],
          ] as const).map(([value, label]) => (
            <label
              key={value}
              className="flex min-h-10 cursor-pointer items-center gap-2 rounded-full bg-paper-deep px-3.5 text-sm font-bold transition-colors has-[:checked]:bg-herb has-[:checked]:text-paper"
            >
              <input
                type="radio"
                name="language"
                checked={lang === value}
                onChange={() => saveLang(value)}
                className="size-4 accent-[color:var(--herb)]"
              />
              {label}
            </label>
          ))}
        </div>
      </fieldset>
    </section>
  );
}
