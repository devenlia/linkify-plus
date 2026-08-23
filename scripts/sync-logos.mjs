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
 */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const REPO = 'https://github.com/homarr-labs/dashboard-icons.git';
const SIZE_CAP = 24 * 1024;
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

	const commit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: dir }).toString().trim();
	const metadata = JSON.parse(readFileSync(join(dir, 'metadata.json'), 'utf8'));
	const available = new Set(readdirSync(join(dir, 'svg')));

	// Start clean so a logo dropped upstream does not linger here forever.
	rmSync(OUT_DIR, { recursive: true, force: true });
	mkdirSync(OUT_DIR, { recursive: true });

	const index = {};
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

		index[name] = [name.replace(/-/g, ' '), ...(entry.aliases ?? []), ...(entry.categories ?? [])]
			.join(' ')
			.toLowerCase();
	}

	writeFileSync(OUT_INDEX, JSON.stringify({ commit, count: Object.keys(index).length, terms: index }));

	console.log(
		`[logos] ${Object.keys(index).length} logos, ${(bytes / 1024 / 1024).toFixed(1)} MB ` +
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
