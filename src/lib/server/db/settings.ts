import { parseUiSettings, type UiSettings } from '#lib/types.ts';
import { db, tx } from './index';

export function getSetting(key: string): string | undefined {
	const row = db.prepare('SELECT value FROM settings WHERE key = ?').get(key) as
		| { value: string }
		| undefined;
	return row?.value;
}

export function setSetting(key: string, value: string): void {
	db.prepare(
		'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value'
	).run(key, value);
}

/** Dashboard settings live under `ui.<name>`, next to the auth secret. */
const UI_KEYS = ['layout', 'frequentRows', 'iconPlates'] as const satisfies (keyof UiSettings)[];

export function getUiSettings(): UiSettings {
	return parseUiSettings(Object.fromEntries(UI_KEYS.map((key) => [key, getSetting(`ui.${key}`)])));
}

export function saveUiSettings(settings: UiSettings): void {
	tx(() => {
		for (const key of UI_KEYS) setSetting(`ui.${key}`, String(settings[key]));
	});
}
