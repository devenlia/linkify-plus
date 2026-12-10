import { afterEach, describe, expect, it, vi } from 'vitest';
import { defaultUiSettings, readUiSettings, UI_COOKIE } from './ui-settings';

const cookies = (value?: string) => ({ get: (name: string) => (name === UI_COOKIE ? value : undefined) });

afterEach(() => {
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

describe('ui settings', () => {
	it('default to the built-in values', () => {
		expect(defaultUiSettings()).toEqual({ layout: 'compact', frequentRows: 1, iconPlates: 'auto' });
	});

	it('take the instance defaults from the environment', () => {
		vi.stubEnv('LINKIFY_LAYOUT', 'columns');
		vi.stubEnv('LINKIFY_FREQUENT_ROWS', '0');
		vi.stubEnv('LINKIFY_ICON_PLATES', 'off');
		expect(defaultUiSettings()).toEqual({ layout: 'columns', frequentRows: 0, iconPlates: 'off' });
	});

	it('warn about an invalid environment value and ignore it', () => {
		const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
		vi.stubEnv('LINKIFY_FREQUENT_ROWS', '7');
		expect(defaultUiSettings().frequentRows).toBe(1);
		expect(warn).toHaveBeenCalledWith(expect.stringContaining('LINKIFY_FREQUENT_ROWS=7'));
	});

	it("prefer the browser's own choice, and fill the rest from the environment", () => {
		vi.stubEnv('LINKIFY_LAYOUT', 'columns');
		vi.stubEnv('LINKIFY_ICON_PLATES', 'off');
		expect(readUiSettings(cookies('layout=comfortable&frequentRows=garbage'))).toEqual({
			layout: 'comfortable',
			frequentRows: 1,
			iconPlates: 'off'
		});
	});
});
