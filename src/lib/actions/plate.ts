/**
 * Puts a contrasting plate behind an image icon that would all but vanish on
 * the tile: a black GitHub mark in dark mode, a white one in light mode.
 *
 * The image is drawn into a tiny canvas and every opaque pixel is checked
 * against the tile colour. If most of the visible artwork is too close to it,
 * the image gets `data-plate`, which app.css turns into a background. Colourful
 * icons are never touched.
 *
 * Works for everything served from our own origin (/icons, /logos). A pasted
 * image from another host taints the canvas; reading it throws, and that icon
 * simply keeps no plate.
 */

const SIZE = 32;
/** Contrast ratio below which a pixel counts as "lost" against the tile. */
const WEAK_CONTRAST = 1.6;
/** Share of the opaque area that has to be lost before a plate is added. */
const WEAK_SHARE = 0.6;
/** Tile backgrounds: white, and slate-900 in dark mode. */
const TILE = { light: 1, dark: luminance(15, 23, 42) };

function channel(value: number): number {
	const s = value / 255;
	return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(r: number, g: number, b: number): number {
	return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b);
}

export const contrast = (a: number, b: number): number =>
	(Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);

/**
 * Share (0–1) of the opaque area of RGBA `pixels` that lacks contrast against
 * a background of luminance `background`.
 */
export function weakShare(pixels: ArrayLike<number>, background: number): number {
	let opaque = 0;
	let weak = 0;
	for (let i = 0; i < pixels.length; i += 4) {
		const alpha = pixels[i + 3] / 255;
		if (alpha < 0.4) continue;
		opaque += alpha;
		const value = luminance(pixels[i], pixels[i + 1], pixels[i + 2]);
		if (contrast(value, background) < WEAK_CONTRAST) weak += alpha;
	}
	return opaque ? weak / opaque : 0;
}

/** Measured once per image and theme; the same icon often appears twice. */
const cache = new Map<string, 'light' | 'dark' | null>();

function measure(image: HTMLImageElement, dark: boolean): 'light' | 'dark' | null {
	const key = `${dark ? 'd' : 'l'}:${image.currentSrc || image.src}`;
	const known = cache.get(key);
	if (known !== undefined) return known;

	let result: 'light' | 'dark' | null = null;
	try {
		const canvas = document.createElement('canvas');
		canvas.width = canvas.height = SIZE;
		const context = canvas.getContext('2d', { willReadFrequently: true });
		if (context) {
			context.drawImage(image, 0, 0, SIZE, SIZE);
			const pixels = context.getImageData(0, 0, SIZE, SIZE).data;
			if (weakShare(pixels, dark ? TILE.dark : TILE.light) > WEAK_SHARE) {
				result = dark ? 'light' : 'dark';
			}
		}
	} catch {
		// Cross-origin image: the canvas is tainted and cannot be read.
	}
	cache.set(key, result);
	return result;
}

export function plate(image: HTMLImageElement, options: { enabled: boolean; dark: boolean }) {
	let current = options;

	function apply() {
		const result = current.enabled && image.naturalWidth ? measure(image, current.dark) : null;
		if (result) image.dataset.plate = result;
		else delete image.dataset.plate;
	}

	image.addEventListener('load', apply);
	if (image.complete) apply();

	return {
		update(next: { enabled: boolean; dark: boolean }) {
			current = next;
			apply();
		},
		destroy() {
			image.removeEventListener('load', apply);
		}
	};
}
