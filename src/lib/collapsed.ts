/**
 * Which categories are folded away. Like the dashboard settings this belongs to
 * whoever is looking, so it lives in a cookie: the server renders the page the
 * way the browser left it, and nothing flashes open first.
 */
export const COLLAPSED_COOKIE = 'linkify-collapsed';

/** Category ids from the cookie; `0` is "Uncategorized". Drops anything else. */
export function parseCollapsed(raw: string | undefined): number[] {
	const ids = (raw ?? '').split('.').filter((part) => /^\d{1,15}$/.test(part));
	return [...new Set(ids.map(Number))];
}

/** A `document.cookie` assignment that remembers `ids` for a year. */
export const collapsedCookie = (ids: Iterable<number>): string =>
	`${COLLAPSED_COOKIE}=${[...ids].join('.')}; path=/; max-age=31536000; samesite=lax`;
