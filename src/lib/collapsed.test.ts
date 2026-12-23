import { describe, expect, it } from 'vitest';
import { COLLAPSED_COOKIE, collapsedCookie, parseCollapsed } from './collapsed.ts';

describe('parseCollapsed', () => {
	it('reads back what collapsedCookie wrote', () => {
		const pair = collapsedCookie([0, 3, 12]).split(';')[0];
		expect(pair).toBe(`${COLLAPSED_COOKIE}=0.3.12`);
		expect(parseCollapsed(pair.split('=')[1])).toEqual([0, 3, 12]);
	});

	it('treats a missing or empty cookie as nothing collapsed', () => {
		expect(parseCollapsed(undefined)).toEqual([]);
		expect(parseCollapsed('')).toEqual([]);
	});

	it('drops duplicates and anything that is not an id', () => {
		expect(parseCollapsed('4.4.-1.x.1e3..7')).toEqual([4, 7]);
	});
});
