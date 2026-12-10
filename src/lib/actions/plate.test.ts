import { describe, expect, it } from 'vitest';
import { contrast, luminance, weakShare } from './plate';

const DARK_TILE = luminance(15, 23, 42);

/** RGBA pixels: `count` copies of one colour. */
const pixels = (...runs: [number, [number, number, number, number]][]) =>
	runs.flatMap(([count, rgba]) => Array.from({ length: count }, () => rgba).flat());

describe('plate measurement', () => {
	it('flags a black logo on the dark tile', () => {
		expect(weakShare(pixels([100, [0, 0, 0, 255]]), DARK_TILE)).toBe(1);
	});

	it('leaves a white logo on the dark tile alone, and flags it on the light one', () => {
		const white = pixels([100, [255, 255, 255, 255]]);
		expect(weakShare(white, DARK_TILE)).toBe(0);
		expect(weakShare(white, 1)).toBe(1);
	});

	it('ignores transparent pixels', () => {
		const logo = pixels([10, [255, 255, 255, 255]], [500, [0, 0, 0, 0]]);
		expect(weakShare(logo, DARK_TILE)).toBe(0);
		expect(weakShare(pixels([50, [0, 0, 0, 0]]), DARK_TILE)).toBe(0);
	});

	it('leaves a colourful logo alone in either theme', () => {
		// Jellyfin-like purple and blue.
		const logo = pixels([50, [170, 92, 195, 255]], [50, [0, 164, 220, 255]]);
		expect(weakShare(logo, DARK_TILE)).toBeLessThan(0.6);
		expect(weakShare(logo, 1)).toBeLessThan(0.6);
	});

	it('computes WCAG contrast', () => {
		expect(contrast(1, 0)).toBeCloseTo(21);
		expect(contrast(0.5, 0.5)).toBe(1);
	});
});
