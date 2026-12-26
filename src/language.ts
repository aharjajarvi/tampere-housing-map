/** The languages the app speaks, by their own names, with how each writes numbers and dates. */
export const languages = {
  fi: { name: 'Suomi', locale: 'fi-FI' },
  en: { name: 'English', locale: 'en-GB' },
} as const;
export type Language = keyof typeof languages;

const FALLBACK: Language = 'en';
const KEY = 'language';

const isLanguage = (value: unknown): value is Language =>
  typeof value === 'string' && Object.hasOwn(languages, value);

/** The first of the browser's languages that the app speaks; English when it speaks none. */
export function matchLanguage(preferred: readonly string[]): Language {
  return (
    preferred.map((tag) => tag.toLowerCase().split('-')[0]).find((tag) => isLanguage(tag)) ??
    FALLBACK
  );
}

/** What the user has chosen; null to follow the browser. */
export function savedLanguage(): Language | null {
  try {
    const saved = localStorage.getItem(KEY);
    return isLanguage(saved) ? saved : null;
  } catch {
    // Storage can be blocked.
    return null;
  }
}

/** Takes effect when the page is loaded again. Throws when the browser refuses to save. */
export function saveLanguage(language: Language | null): void {
  if (language === null) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, language);
}

// The pipeline shares some modules with the app, but has no user to follow.
const isBrowser = typeof window !== 'undefined';

/** The language that following the browser gives. */
export const browserLanguage = isBrowser ? matchLanguage(navigator.languages) : FALLBACK;

/** In use until the page is reloaded, so that modules may read their texts once. */
export const language = (isBrowser ? savedLanguage() : null) ?? browserLanguage;
export const { locale } = languages[language];
