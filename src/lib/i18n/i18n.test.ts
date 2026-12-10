import { afterEach, describe, expect, it } from 'vitest';
import { de } from './de.ts';
import { en } from './en.ts';
import { compareNames, locale, parseLocale, setLocale, t } from './index.ts';
import { faviconErrorMessage } from '#lib/types.ts';

afterEach(() => setLocale('en'));

/** Every leaf path of a dictionary, with the arity of the functions. */
function shape(value: unknown, path = ''): string[] {
	if (typeof value === 'function') return [`${path}()${value.length}`];
	if (value && typeof value === 'object') {
		return Object.entries(value).flatMap(([key, entry]) => shape(entry, `${path}.${key}`));
	}
	return [path];
}

describe('dictionaries', () => {
	it('have the same keys and placeholders in every language', () => {
		expect(shape(de).sort()).toEqual(shape(en).sort());
	});

	it('leave no entry empty', () => {
		const leaves = (dict: object) =>
			shape(dict).filter((path) => !path.includes('()'));
		for (const dict of [en, de]) {
			for (const path of leaves(dict)) {
				const value = path
					.slice(1)
					.split('.')
					.reduce<unknown>((node, key) => (node as Record<string, unknown>)[key], dict);
				expect(value, path).not.toBe('');
			}
		}
	});
});

describe('parseLocale', () => {
	it.each([
		['en', 'en'],
		['de', 'de'],
		['DE', 'de'],
		[' de-AT ', 'de'],
		['de_DE.UTF-8', 'de'],
		['en-US', 'en']
	])('reads %j as %s', (input, expected) => {
		expect(parseLocale(input)).toBe(expected);
	});

	it.each([undefined, null, '', 'fr', 'deutsch'])('rejects %j', (input) => {
		expect(parseLocale(input)).toBeNull();
	});
});

describe('setLocale', () => {
	it('defaults to English', () => {
		expect(locale()).toBe('en');
		expect(t.header.settings).toBe('Settings');
	});

	it('switches the live dictionary for every importer', () => {
		setLocale('de');
		expect(locale()).toBe('de');
		expect(t.header.settings).toBe('Einstellungen');
		expect(faviconErrorMessage('dns')).toMatch(/nicht auflösbar/);
	});

	it('sorts names by the rules of the active language', () => {
		setLocale('de');
		expect(['Zebra', 'Ärger', 'apfel'].toSorted(compareNames)).toEqual(['apfel', 'Ärger', 'Zebra']);
	});
});
