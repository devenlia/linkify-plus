import type { Cookies } from '@sveltejs/kit';
import * as env from '$app/env/private';
import { parseUiSettings, type UiSettings } from '#lib/types.ts';
import { COOKIE_PATH } from './auth';

/**
 * Dashboard settings belong to whoever is looking, not to the instance: each
 * browser keeps its own in this cookie. Once there are user accounts they move
 * to the user. The instance only sets the defaults, through the environment.
 */
export const UI_COOKIE = 'lp_ui';
const MAX_AGE = 60 * 60 * 24 * 365;

const ENV_KEYS = {
	layout: 'LINKIFY_LAYOUT',
	frequentRows: 'LINKIFY_FREQUENT_ROWS',
	iconPlates: 'LINKIFY_ICON_PLATES'
} as const satisfies Record<keyof UiSettings, string>;

const warned = new Set<string>();

/** The instance defaults: `LINKIFY_LAYOUT` and friends, over the built-in ones. */
export function defaultUiSettings(): UiSettings {
	const raw = Object.fromEntries(
		Object.entries(ENV_KEYS).map(([key, name]) => [key, env[name as keyof typeof env]?.trim() || undefined])
	) as Partial<Record<keyof UiSettings, string>>;
	const parsed = parseUiSettings(raw);

	for (const [key, name] of Object.entries(ENV_KEYS) as [keyof UiSettings, string][]) {
		const value = raw[key];
		if (value !== undefined && String(parsed[key]) !== value && !warned.has(name)) {
			warned.add(name);
			console.warn(`[linkify] ${name}=${value} is not valid — using ${parsed[key]}.`);
		}
	}
	return parsed;
}

/** This browser's settings; anything it never chose follows the instance default. */
export function readUiSettings(cookies: Pick<Cookies, 'get'>): UiSettings {
	const stored = new URLSearchParams(cookies.get(UI_COOKIE) ?? '');
	const raw = Object.fromEntries(
		(Object.keys(ENV_KEYS) as (keyof UiSettings)[])
			.filter((key) => stored.has(key))
			.map((key) => [key, stored.get(key)])
	);
	return parseUiSettings(raw, defaultUiSettings());
}

export function writeUiSettings(cookies: Pick<Cookies, 'set'>, url: URL, settings: UiSettings): void {
	const value = new URLSearchParams(
		Object.entries(settings).map(([key, entry]) => [key, String(entry)])
	).toString();
	cookies.set(UI_COOKIE, value, {
		path: COOKIE_PATH,
		httpOnly: true,
		sameSite: 'lax',
		// Same reasoning as the session cookie: plain HTTP on the LAN is common.
		secure: url.protocol === 'https:',
		maxAge: MAX_AGE
	});
}
