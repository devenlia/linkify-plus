import { describe, expect, it } from 'vitest';
import { columnCount, packColumns } from './columns.ts';

describe('columnCount', () => {
	it('fits as many 20rem columns as the width allows', () => {
		// 3 × 320 px + 2 × 16 px gap = 992 px
		expect(columnCount(992, 16, 10)).toBe(3);
		expect(columnCount(991, 16, 10)).toBe(2);
		expect(columnCount(1760, 16, 10)).toBe(5);
	});

	it('never makes more columns than cards, and at least one', () => {
		expect(columnCount(1760, 16, 2)).toBe(2);
		expect(columnCount(200, 16, 5)).toBe(1);
		expect(columnCount(1760, 16, 0)).toBe(1);
	});
});

describe('packColumns', () => {
	it('fills the first row left to right in order', () => {
		expect(packColumns([5, 5, 5], 3)).toEqual([[0], [1], [2]]);
	});

	it('puts every further card under the shortest column', () => {
		// After the first row column 1 is shortest, then column 2.
		expect(packColumns([10, 2, 6, 3, 3], 3)).toEqual([[0], [1, 3, 4], [2]]);
	});

	it('breaks ties towards the left', () => {
		expect(packColumns([1, 1, 1, 1], 2)).toEqual([
			[0, 2],
			[1, 3]
		]);
	});

	it('handles a single column and no cards', () => {
		expect(packColumns([3, 1], 1)).toEqual([[0, 1]]);
		expect(packColumns([], 3)).toEqual([[], [], []]);
	});
});
