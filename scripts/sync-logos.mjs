/**
 * Vendors the dashboard-icons logo set.
 *
 *   pnpm logos:sync
 *
 * Writes two things, both committed:
 *   static/logos/<name>.svg      the artwork, served straight off disk
 *   src/lib/server/logo-index.json  name -> search terms, ~150 KB
 *
 * The SVGs are static files rather than one bundled JSON on purpose. Parsing
 * 6.5 MB of JSON into a couple of thousand objects cost about 140 MB of RSS,
 * which is absurd for an app whose pitch is one small container. As files they
 * cost nothing: the server streams them and the browser caches them.
 *
 * Downloading at build time instead would make CI and the Docker build depend
 * on GitHub being reachable, and a silent failure there would ship an image
 * with an empty logo library.
 *
 * Only SVG logos are taken, and only below SIZE_CAP: a few upstream entries
 * are multi-megabyte traced artwork that would dominate the image for no
 * benefit at 40x40 pixels.
 *
 * Logos with a light and a dark variant upstream (`colors` in metadata.json)
 * get those files too, and the index records which file to show in which
 * theme. The upstream labels cannot be trusted for that — `portainer-dark` is
 * the light one, `apple-light` is listed as `dark` — so the script measures
 * the brightness of each variant itself and picks by that.
 *
 *   LOGOS_REF=<commit> pnpm logos:sync   re-vendors a specific upstream commit
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REPO = 'https://github.com/homarr-labs/dashboard-icons.git';
const SIZE_CAP = 24 * 1024;
/** Variants this close in brightness are not worth a theme switch. */
const MIN_TONE_GAP = 0.15;
const OUT_DIR = new URL('../static/logos/', import.meta.url);
const OUT_INDEX = new URL('../src/lib/server/logo-index.json', import.meta.url);

const dir = mkdtempSync(join(tmpdir(), 'dashboard-icons-'));
console.log(`[logos] sparse clone into ${dir}`);

try {
	// blob:none + sparse pulls the svg directory only, not a gigabyte of history.
	execFileSync('git', ['clone', '--depth', '1', '--filter=blob:none', '--sparse', REPO, dir], {
		stdio: 'pipe'
	});
	execFileSync('git', ['sparse-checkout', 'set', 'svg'], { cwd: dir, stdio: 'pipe' });
	const ref = process.env.LOGOS_REF;
	if (ref) {
		execFileSync('git', ['fetch', '--depth', '1', '--filter=blob:none', 'origin', ref], { cwd: dir, stdio: 'pipe' });
		execFileSync('git', ['checkout', '--quiet', 'FETCH_HEAD'], { cwd: dir, stdio: 'pipe' });
	}

	const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir }).toString().trim();
	const metadata = JSON.parse(readFileSync(join(dir, 'metadata.json'), 'utf8'));
	const available = new Set(readdirSync(join(dir, 'svg')));

	// Start clean so a logo dropped upstream does not linger here forever.
	rmSync(OUT_DIR, { recursive: true, force: true });
	mkdirSync(OUT_DIR, { recursive: true });

	const index = {};
	/** name -> [file for the light theme, file for the dark theme] */
	const themed = {};
	let bytes = 0;
	let skippedLarge = 0;
	let skippedMissing = 0;

	for (const [name, entry] of Object.entries(metadata)) {
		if (entry.base !== 'svg') continue;
		if (!/^[a-z0-9][a-z0-9._-]*$/.test(name)) continue;

		const file = `${name}.svg`;
		if (!available.has(file)) {
			skippedMissing += 1;
			continue;
		}

		const raw = readFileSync(join(dir, 'svg', file), 'utf8');
		if (Buffer.byteLength(raw) > SIZE_CAP) {
			skippedLarge += 1;
			continue;
		}

		const svg = clean(raw);
		if (!svg) continue;

		writeFileSync(new URL(file, OUT_DIR), svg);
		bytes += Buffer.byteLength(svg);

		// Variants are not search entries of their own: the picker shows the
		// logo once and the theme decides which file is drawn.
		const variants = [{ name, svg }];
		for (const variant of new Set(Object.values(entry.colors ?? {}))) {
			if (variant === name || !/^[a-z0-9][a-z0-9._-]*$/.test(variant)) continue;
			if (!available.has(`${variant}.svg`)) continue;
			const variantRaw = readFileSync(join(dir, 'svg', `${variant}.svg`), 'utf8');
			if (Buffer.byteLength(variantRaw) > SIZE_CAP) continue;
			const variantSvg = clean(variantRaw);
			if (variantSvg) variants.push({ name: variant, svg: variantSvg });
		}
		if (variants.length > 1) {
			const ranked = variants
				.map((variant) => ({ ...variant, tone: tone(variant.svg) }))
				.sort((a, b) => a.tone - b.tone);
			const darkest = ranked[0];
			const lightest = ranked[ranked.length - 1];
			if (lightest.tone - darkest.tone >= MIN_TONE_GAP) {
				for (const variant of [darkest, lightest]) {
					if (variant.name === name) continue;
					writeFileSync(new URL(`${variant.name}.svg`, OUT_DIR), variant.svg);
					bytes += Buffer.byteLength(variant.svg);
				}
				themed[name] = [darkest.name, lightest.name];
			}
		}

		index[name] = [name.replace(/-/g, ' '), ...(entry.aliases ?? []), ...(entry.categories ?? [])]
			.join(' ')
			.toLowerCase();
	}

	writeFileSync(
		OUT_INDEX,
		JSON.stringify({ commit, count: Object.keys(index).length, terms: index, themed })
	);

	console.log(
		`[logos] ${Object.keys(index).length} logos (${Object.keys(themed).length} themed), ` +
			`${(bytes / 1024 / 1024).toFixed(1)} MB ` +
			`(skipped ${skippedLarge} oversized, ${skippedMissing} missing)`
	);
} finally {
	rmSync(dir, { recursive: true, force: true });
}

/**
 * These are served as files, so anything active inside them would run for
 * someone opening the URL directly. Scripts, event handlers, embedded HTML and
 * references to other hosts all go.
 */
function clean(raw) {
	const svg = raw
		.replace(/<\?xml[\s\S]*?\?>/gi, '')
		.replace(/<!DOCTYPE[\s\S]*?>/gi, '')
		.replace(/<!--[\s\S]*?-->/g, '')
		// Both forms: a few upstream files carry an empty self-closing <script/>
		// left behind by a browser extension when the artwork was saved.
		.replace(/<script\b[^>]*\/>/gi, '')
		.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
		.replace(/<foreignObject\b[^>]*\/>/gi, '')
		.replace(/<foreignObject\b[^>]*>[\s\S]*?<\/foreignObject\s*>/gi, '')
		.replace(/\son\w+\s*=\s*("[^"]*"|'[^']*')/gi, '')
		// Leaves data: URIs alone; only off-host references are dropped.
		.replace(/\s(?:xlink:)?href\s*=\s*("(?:https?:|\/\/)[^"]*"|'(?:https?:|\/\/)[^']*')/gi, '')
		.replace(/>\s+</g, '><')
		.replace(/\s{2,}/g, ' ')
		.trim();
	return svg.startsWith('<svg') ? svg : '';
}

/** Relative luminance (0 = black, 1 = white) of a CSS colour, or null. */
function luminance(value) {
	const NAMED = { white: '#ffffff', black: '#000000', none: null, transparent: null, currentcolor: null };
	const raw = value.trim().toLowerCase();
	let hex = raw in NAMED ? NAMED[raw] : raw;
	if (!hex) return null;
	let rgb;
	const fn = hex.match(/^rgba?\(\s*(\d+)[\s,]+(\d+)[\s,]+(\d+)/);
	if (fn) rgb = fn.slice(1, 4).map(Number);
	else {
		if (/^#[0-9a-f]{3}$/.test(hex)) hex = '#' + [...hex.slice(1)].map((c) => c + c).join('');
		if (!/^#[0-9a-f]{6}/.test(hex)) return null;
		rgb = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
	}
	const [r, g, b] = rgb.map((c) => {
		const s = c / 255;
		return s <= 0.04045 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
	});
	return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * Rough brightness of a logo: the mean luminance of the colours it paints
 * with. Only good for comparing variants of the same artwork, which is all it
 * is used for. Shapes without a fill are black, as in a browser.
 */
function tone(svg) {
	const colours = [...svg.matchAll(/(?:fill|stroke|stop-color)\s*[:=]\s*["']?([^"';)>\s]+\)?)/gi)]
		.map((match) => luminance(match[1]))
		.filter((value) => value !== null);
	const shapes = (svg.match(/<(path|circle|rect|polygon|ellipse)\b/gi) ?? []).length;
	const unfilled = Math.max(0, shapes - colours.length);
	const values = [...colours, ...Array(Math.min(unfilled, 1)).fill(0)];
	return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : 0;
}
