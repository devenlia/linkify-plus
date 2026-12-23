import { createHash } from 'node:crypto';
import * as env from '$app/env/private';
import type { FailureCode } from '#lib/types.ts';
import { findIconByOrigin, upsertIcon } from './db/icons';

const USER_AGENT = 'Linkify+/1.0 (+favicon fetcher)';
const HTML_LIMIT = 512 * 1024;
const ICON_LIMIT = 256 * 1024;
const TIMEOUT_MS = 5000;
/** How long a failed lookup is remembered before trying again. */
const FAILURE_TTL = 60 * 60 * 24;
/** Icon requests per lookup, /favicon.ico fallbacks included. */
const MAX_CANDIDATES = 6;

export const insecureTls = (): boolean => env.LINKIFY_INSECURE_TLS === '1';

// Homelab services routinely use self-signed certificates. Opt-in, because it
// disables certificate validation for every outbound request of the process —
// which for this app means favicon lookups and nothing else.
if (insecureTls()) {
	process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
}

const CERT_CODES = new Set([
	'DEPTH_ZERO_SELF_SIGNED_CERT',
	'SELF_SIGNED_CERT_IN_CHAIN',
	'UNABLE_TO_VERIFY_LEAF_SIGNATURE',
	'UNABLE_TO_GET_ISSUER_CERT_LOCALLY',
	'ERR_TLS_CERT_ALTNAME_INVALID',
	'CERT_HAS_EXPIRED',
	'CERT_NOT_YET_VALID'
]);

export function classify(error: unknown): FailureCode {
	const err = error as { name?: string; code?: string; cause?: { code?: string } };
	const code = err?.cause?.code ?? err?.code ?? '';

	if (CERT_CODES.has(code)) return 'cert';
	if (err?.name === 'TimeoutError' || code === 'UND_ERR_HEADERS_TIMEOUT') return 'timeout';
	if (code === 'ENOTFOUND' || code === 'EAI_AGAIN') return 'dns';
	if (code === 'ECONNREFUSED') return 'refused';
	if (code.startsWith('ERR_SSL') || code.startsWith('ERR_TLS')) return 'tls';
	return 'network';
}

export function normalizeUrl(input: string): string | null {
	const trimmed = input.trim();
	if (!trimmed) return null;
	const candidate = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
	try {
		const url = new URL(candidate);
		if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;
		if (!url.hostname) return null;
		return url.toString();
	} catch {
		return null;
	}
}

function originOf(url: string): string | null {
	try {
		return new URL(url).origin;
	} catch {
		return null;
	}
}

type Fetched =
	| { ok: true; bytes: Uint8Array; contentType: string; url: string }
	| { ok: false; reason: FailureCode };

async function fetchLimited(
	url: string,
	maxBytes: number,
	accept: string,
	/** HTML only needs its head, so a large page is truncated instead of dropped. */
	truncate = false
): Promise<Fetched> {
	let response: Response;
	try {
		response = await fetch(url, {
			signal: AbortSignal.timeout(TIMEOUT_MS),
			redirect: 'follow',
			headers: { 'user-agent': USER_AGENT, accept }
		});
	} catch (error) {
		return { ok: false, reason: classify(error) };
	}
	if (!response.ok || !response.body) {
		// An unread body keeps the connection busy until it is collected.
		await response.body?.cancel().catch(() => {});
		return { ok: false, reason: 'http' };
	}

	const reader = response.body.getReader();
	const chunks: Uint8Array[] = [];
	let total = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) break;
			if (total + value.length > maxBytes) {
				if (!truncate) {
					await reader.cancel();
					return { ok: false, reason: 'http' };
				}
				chunks.push(value.subarray(0, maxBytes - total));
				total = maxBytes;
				await reader.cancel();
				break;
			}
			total += value.length;
			chunks.push(value);
		}
	} catch (error) {
		return { ok: false, reason: classify(error) };
	}

	const bytes = new Uint8Array(total);
	let offset = 0;
	for (const chunk of chunks) {
		bytes.set(chunk, offset);
		offset += chunk.length;
	}
	return {
		ok: true,
		bytes,
		contentType: response.headers.get('content-type') ?? '',
		// After redirects, relative icon paths resolve against where we ended up.
		url: response.url || url
	};
}

/**
 * Servers often serve icons as application/octet-stream, so the bytes decide.
 * Returns the mime type to store, or null if this is not an image we can show.
 */
export function sniffImage(bytes: Uint8Array, contentType: string): string | null {
	const at = (offset: number, ...signature: number[]) =>
		signature.every((byte, i) => bytes[offset + i] === byte);

	if (at(0, 0x89, 0x50, 0x4e, 0x47)) return 'image/png';
	if (at(0, 0xff, 0xd8, 0xff)) return 'image/jpeg';
	if (at(0, 0x47, 0x49, 0x46, 0x38)) return 'image/gif';
	if (at(0, 0x00, 0x00, 0x01, 0x00)) return 'image/x-icon';
	// RIFF is a container; only the WEBP form is an image (not WAV or AVI).
	if (at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50)) return 'image/webp';

	const head = new TextDecoder().decode(bytes.subarray(0, 512)).trimStart().toLowerCase();
	if (head.startsWith('<svg') || (/^<(\?xml|!--|!doctype)/.test(head) && head.includes('<svg'))) {
		return 'image/svg+xml';
	}

	// An HTML error page sent with a wrong content type is not an icon.
	if (head.startsWith('<')) return null;

	const mime = contentType.split(';')[0].trim().toLowerCase();
	return mime.startsWith('image/') && mime !== 'image/svg+xml' ? mime : null;
}

/** The name an icon is served under. It must follow from the bytes: `/icons/<hash>` is cached for good. */
export const iconHash = (bytes: Uint8Array): string =>
	createHash('sha256').update(bytes).digest('hex').slice(0, 32);

type Candidate = { url: string; score: number };

function parseSizes(sizes: string | undefined): number {
	if (!sizes) return 0;
	if (sizes.toLowerCase().includes('any')) return 512;
	// Several sizes may be listed ("16x16 32x32"); the largest is what we get.
	let largest = 0;
	for (const match of sizes.matchAll(/(\d+)\s*[x×]\s*(\d+)/gi)) {
		largest = Math.max(largest, Number(match[1]));
	}
	return largest;
}

/**
 * Reads one attribute of a tag. The lookbehind keeps `rel` from matching
 * inside `data-rel`, which would otherwise make any tagged link look like an
 * icon.
 */
function attribute(tag: string, name: string): string | undefined {
	const match = tag.match(
		new RegExp(`(?<![\\w-])${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i')
	);
	return match ? (match[2] ?? match[3] ?? match[4]) : undefined;
}

const ENTITIES: Record<string, string> = {
	amp: '&',
	lt: '<',
	gt: '>',
	quot: '"',
	apos: "'",
	nbsp: ' ',
	ndash: '–',
	mdash: '—',
	middot: '·',
	bull: '•',
	hellip: '…',
	raquo: '»',
	laquo: '«',
	copy: '©',
	reg: '®',
	trade: '™',
	auml: 'ä',
	ouml: 'ö',
	uuml: 'ü',
	Auml: 'Ä',
	Ouml: 'Ö',
	Uuml: 'Ü',
	szlig: 'ß'
};

/** Enough entity decoding for page titles, which would otherwise read "A &amp; B". */
export function decodeEntities(value: string): string {
	return value.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (entity, body: string) => {
		if (body[0] === '#') {
			const code = body[1] === 'x' || body[1] === 'X' ? parseInt(body.slice(2), 16) : Number(body.slice(1));
			return code > 0 && code <= 0x10ffff ? String.fromCodePoint(code) : entity;
		}
		return ENTITIES[body] ?? entity;
	});
}

/** True for the rel values that name a real favicon. */
function isIconRel(rel: string): boolean {
	// `mask-icon` is Safari's monochrome pinned-tab silhouette, and would show
	// as a black blob; it is only matched by a naive `includes('icon')`.
	return rel
		.toLowerCase()
		.split(/\s+/)
		.some((token) => token === 'icon' || token.startsWith('apple-touch-icon'));
}

/** Extracts the page title and every declared icon, best guess first. */
export function parseHtml(html: string, pageUrl: string): { title: string | null; icons: Candidate[] } {
	const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
	const title = titleMatch
		? decodeEntities(titleMatch[1]).replace(/\s+/g, ' ').trim().slice(0, 120) || null
		: null;

	// A <base href> changes what every relative icon path is relative to.
	let baseUrl = pageUrl;
	const baseTag = html.match(/<base\b[^>]*>/i)?.[0];
	const baseHref = baseTag ? attribute(baseTag, 'href') : undefined;
	if (baseHref) {
		try {
			baseUrl = new URL(decodeEntities(baseHref), pageUrl).toString();
		} catch {
			// Keep the page URL.
		}
	}

	const icons: Candidate[] = [];
	for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
		const rel = attribute(tag, 'rel');
		if (!rel || !isIconRel(rel)) continue;
		const href = attribute(tag, 'href');
		if (!href) continue;

		let resolved: URL;
		try {
			resolved = new URL(decodeEntities(href.trim()), baseUrl);
		} catch {
			continue;
		}
		if (resolved.protocol !== 'http:' && resolved.protocol !== 'https:') continue;

		let score = parseSizes(attribute(tag, 'sizes'));
		// Scalable icons beat any raster size, and Apple touch icons are the
		// most reliably high-resolution thing most sites ship.
		const type = attribute(tag, 'type')?.toLowerCase();
		if (type === 'image/svg+xml' || resolved.pathname.toLowerCase().endsWith('.svg')) score = 900;
		if (rel.toLowerCase().includes('apple-touch-icon')) score += 1000;
		icons.push({ url: resolved.toString(), score });
	}

	icons.sort((a, b) => b.score - a.score);
	return { title, icons };
}

export type SiteMetadata = {
	title: string | null;
	iconId: number | null;
	iconHash: string | null;
	/** null when an icon was found; otherwise why the lookup failed. */
	error: FailureCode | null;
};

async function fetchPage(url: string) {
	const page = await fetchLimited(url, HTML_LIMIT, 'text/html,application/xhtml+xml', true);
	if (!page.ok) return { page, parsed: { title: null, icons: [] as Candidate[] } };
	const html = new TextDecoder('utf-8', { fatal: false }).decode(page.bytes);
	return { page, parsed: parseHtml(html, page.url) };
}

/**
 * Fetches title and favicon for a URL and caches the icon per origin, so a
 * second link to the same host costs no icon request.
 *
 * The title belongs to the page, not the origin, so it is never cached. With
 * `title: false` a cached origin costs no request at all; the link form passes
 * that when the user already typed a name.
 */
export async function resolveSite(
	url: string,
	options: { force?: boolean; title?: boolean } = {}
): Promise<SiteMetadata> {
	const wantTitle = options.title ?? true;
	const origin = originOf(url);
	if (!origin) return { title: null, iconId: null, iconHash: null, error: 'network' };

	const cached = findIconByOrigin(origin);
	const expired = cached && !cached.hash && Date.now() / 1000 - cached.fetchedAt > FAILURE_TTL;
	// A cert failure recorded before LINKIFY_INSECURE_TLS was switched on is
	// worth retrying immediately instead of waiting out the failure TTL.
	const nowTrusted = cached?.error === 'cert' && insecureTls();

	if (cached && !options.force && !expired && !nowTrusted) {
		// Only worth a request if the page answered last time; an unreachable
		// host would just cost another timeout.
		const reachable = Boolean(cached.hash) || cached.error === 'no-icon';
		const title = wantTitle && reachable ? (await fetchPage(url)).parsed.title : null;
		return {
			title,
			iconId: cached.id,
			iconHash: cached.hash,
			error: cached.error as FailureCode | null
		};
	}

	const { page, parsed } = await fetchPage(url);

	// The page itself failing is the most informative error we have; a later
	// 404 on /favicon.ico would only mask a cert or DNS problem.
	let reason: FailureCode = page.ok ? 'no-icon' : page.reason;

	// /favicon.ico of wherever the page redirected to first, then of the
	// origin the link points at.
	const fallbacks = [...new Set([page.ok ? originOf(page.url) : null, origin])]
		.filter((value): value is string => Boolean(value))
		.map((base) => `${base}/favicon.ico`);
	const declared = parsed.icons.slice(0, MAX_CANDIDATES - fallbacks.length).map((icon) => icon.url);
	const candidates = [...new Set([...declared, ...fallbacks])];

	for (const candidate of candidates) {
		const result = await fetchLimited(candidate, ICON_LIMIT, 'image/*');
		if (!result.ok) {
			// With the page reachable, a 404 on an icon just means "no icon";
			// only a connection-level failure says something more useful.
			if (page.ok && result.reason !== 'http') reason = result.reason;
			continue;
		}
		if (result.bytes.length === 0) continue;

		const mime = sniffImage(result.bytes, result.contentType);
		if (!mime) continue;

		const hash = iconHash(result.bytes);
		const iconId = upsertIcon(origin, { hash, mime, data: result.bytes });
		return { title: parsed.title, iconId, iconHash: hash, error: null };
	}

	// A successfully fetched icon is never replaced by a transient failure:
	// a forced reload while the service is down keeps the icon it had.
	if (cached?.hash) {
		return { title: parsed.title, iconId: cached.id, iconHash: cached.hash, error: reason };
	}

	// Remember the failure so a broken host is not re-fetched on every save.
	const iconId = upsertIcon(origin, null, reason);
	return { title: parsed.title, iconId, iconHash: null, error: reason };
}
