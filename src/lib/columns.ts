/**
 * Layout maths for the column view: how many columns fit, and which card goes
 * into which column.
 *
 * The column view used CSS multi-column before. That balances by rendered
 * height and fills column by column, so cards landed below each other while
 * columns to the right stayed empty, and every height change during a drag
 * re-balanced the whole board. Here the browser only reports the width; the
 * assignment is computed from data and stays put while a drag preview changes
 * the card heights.
 */

/** Remembers the fitting column count per device, for server rendering. */
export const COLUMNS_COOKIE = 'linkify-columns';

/** A card never gets narrower than this, so its rows stay readable. */
export const MIN_COLUMN_REM = 20;
/** Nor wider: with few cards the columns are centred instead of stretched. */
export const MAX_COLUMN_REM = 30;
export const COLUMN_GAP_REM = 1;

/** Columns that fit into `width` pixels, never more than there are cards. */
export function columnCount(width: number, remPx: number, cards = Infinity): number {
	const min = MIN_COLUMN_REM * remPx;
	const gap = COLUMN_GAP_REM * remPx;
	const fit = Math.max(1, Math.floor((width + gap) / (min + gap)));
	return Math.max(1, Math.min(fit, cards));
}

/**
 * Masonry by weight: every card goes into the column that is shortest so far,
 * the leftmost one on a tie. The first row therefore always reads left to
 * right in the stored order, and the rest fills the gaps.
 *
 * Returns the card indices per column.
 */
export function packColumns(weights: number[], columns: number): number[][] {
	const result: number[][] = Array.from({ length: Math.max(1, columns) }, () => []);
	const heights = result.map(() => 0);
	weights.forEach((weight, index) => {
		let target = 0;
		for (let column = 1; column < heights.length; column++) {
			if (heights[column] < heights[target]) target = column;
		}
		result[target].push(index);
		heights[target] += weight;
	});
	return result;
}
