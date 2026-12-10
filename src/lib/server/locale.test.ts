import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyConfiguredLocale, configuredLocale } from './locale.ts';
import { setLocale, t } from '#lib/i18n/index.ts';

afterEach(() => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
	setLocale('en');
});

describe('configuredLocale', () => {
	it('is English without LINKIFY_LANG', () => {
		vi.stubEnv('LINKIFY_LANG', undefined);
		expect(configuredLocale()).toBe('en');
	});

	it('follows LINKIFY_LANG', () => {
		vi.stubEnv('LINKIFY_LANG', 'de');
		expect(configuredLocale()).toBe('de');
	});

	it('falls back to English for an unsupported language, with a warning', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		vi.stubEnv('LINKIFY_LANG', 'fr');
		expect(configuredLocale()).toBe('en');
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('LINKIFY_LANG=fr'));
	});
});

describe('applyConfiguredLocale', () => {
	it('switches the server-side messages', () => {
		vi.stubEnv('LINKIFY_LANG', 'de');
		expect(applyConfiguredLocale()).toBe('de');
		expect(t.login.wrong).toBe('Falsches Passwort.');
	});
});
