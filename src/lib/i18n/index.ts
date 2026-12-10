import { de } from './de.ts';
import { en, type Messages } from './en.ts';

/**
 * A deliberately tiny i18n layer: one dictionary per language, chosen once per
 * instance by `LINKIFY_LANG`. The language never changes while the app runs,
 * so `t` needs no reactivity — the server sets it at startup and the root
 * layout sets it in the browser before anything else renders.
 */
export const LOCALES = ['en', 'de'] as const;
export type Locale = (typeof LOCALES)[number];
export type { Messages };

export const DEFAULT_LOCALE: Locale = 'en';

const DICTIONARIES: Record<Locale, Messages> = { en, de };

/** Accepts `de`, `DE`, `de-AT` or `de_DE.UTF-8`; anything unknown is `null`. */
export function parseLocale(value: string | null | undefined): Locale | null {
	const base = value?.trim().toLowerCase().split(/[-_.]/)[0];
	return LOCALES.includes(base as Locale) ? (base as Locale) : null;
}

let current: Locale = DEFAULT_LOCALE;

/** The active dictionary. A live binding: importers always see the current one. */
export let t: Messages = DICTIONARIES[DEFAULT_LOCALE];

export function setLocale(locale: Locale): void {
	current = locale;
	t = DICTIONARIES[locale];
}

export const locale = (): Locale => current;

/** Collation for sorting by name in the active language. */
export const compareNames = (a: string, b: string): number =>
	a.localeCompare(b, current, { sensitivity: 'base' });
