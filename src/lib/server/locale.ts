import * as env from '$app/env/private';
import { DEFAULT_LOCALE, LOCALES, parseLocale, setLocale, type Locale } from '#lib/i18n/index.ts';

let warned = false;

/** The instance language from `LINKIFY_LANG`, falling back to English. */
export function configuredLocale(): Locale {
	const raw = env.LINKIFY_LANG;
	const parsed = parseLocale(raw);
	if (!parsed && raw?.trim() && !warned) {
		warned = true;
		console.warn(
			`[linkify] LINKIFY_LANG=${raw} is not supported (${LOCALES.join(', ')}) — using ${DEFAULT_LOCALE}.`
		);
	}
	return parsed ?? DEFAULT_LOCALE;
}

/** Points the shared dictionary at the configured language and returns it. */
export function applyConfiguredLocale(): Locale {
	const locale = configuredLocale();
	setLocale(locale);
	return locale;
}
