/**
 * Sanitiser for the vendored logo SVGs (see sync-logos.mjs).
 *
 * The logos are served as static files without a CSP header, so anything
 * active inside them would run for someone opening `/logos/<name>.svg`
 * directly. Regex stripping alone is not a guarantee (a removal can splice a
 * new `<script` together out of the remaining characters), so this works in
 * two steps: strip what is known to be dangerous until nothing changes any
 * more, then reject the whole file if anything suspicious is still left.
 * Dropping a logo is cheap; serving a script is not.
 */

const STRIP = [
	/<\?xml[\s\S]*?\?>/gi,
	/<!DOCTYPE[\s\S]*?>/gi,
	/<!--[\s\S]*?-->/g,
	// Both forms: a few upstream files carry an empty self-closing <script/>
	// left behind by a browser extension when the artwork was saved.
	/<script\b[^>]*\/>/gi,
	/<script\b[^>]*>[\s\S]*?<\/script\b[^>]*>/gi,
	/<foreignObject\b[^>]*\/>/gi,
	/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject\b[^>]*>/gi,
	// Event handlers, quoted or not.
	/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
	// Only fragment references and embedded images may stay: everything else
	// is either another host or a scheme such as javascript:.
	/\s(?:xlink:)?href\s*=\s*(?:"(?!#|data:image\/)[^"]*"|'(?!#|data:image\/)[^']*'|(?!["'#])[^\s>]+)/gi
];

/** Whitespace character references (`&#10;`) are common in Inkscape output and harmless. */
const ENTITY = /&#(?!(?:9|10|13|32|x9|xa|xd|x20);)/i;

const UNSAFE = [
	/<script\b/i,
	/<foreignObject\b/i,
	/<(?:iframe|embed|object|handler|listener)\b/i,
	/\son[a-z]+\s*=/i,
	/javascript\s*:/i,
	// SMIL can rewrite an href after the strip above has run.
	/attributeName\s*=\s*["']?(?:xlink:)?href\b/i,
	ENTITY
];

/** Returns the first pattern a sanitised SVG still matches, or null if it is clean. */
export function unsafePattern(svg) {
	return UNSAFE.find((pattern) => pattern.test(svg)) ?? null;
}

/** Returns the cleaned SVG, or '' if it is not an SVG or cannot be made safe. */
export function sanitizeSvg(raw) {
	let svg = raw;
	for (let previous = null; previous !== svg; ) {
		previous = svg;
		for (const pattern of STRIP) svg = svg.replace(pattern, '');
	}
	svg = svg
		.replace(/>\s+</g, '><')
		.replace(/\s{2,}/g, ' ')
		.trim();
	if (!svg.startsWith('<svg')) return '';
	return unsafePattern(svg) ? '' : svg;
}
