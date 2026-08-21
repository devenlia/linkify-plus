import { createHash } from 'node:crypto';
import { env } from '$env/dynamic/private';
import type { FailureCode } from '$lib/types';
import { findIconByOrigin, upsertIcon } from './db/icons';

const USER_AGENT = 'Linkify+/1.0 (+favicon fetcher)';
const HTML_LIMIT = 512 * 1024;
const ICON_LIMIT = 256 * 1024;
const TIMEOUT_MS = 5000;
/** How long a failed lookup is remembered before trying again. */
const FAILURE_TTL = 60 * 60 * 24;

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
	'ERR_TLS_CERT_ALTNAME_INVALID',
	'CERT_HAS_EXPIRED',
	'CERT_NOT_YET_VALID',
	'ERR_TLS_INVALID_PROTOCOL_VERSION'
]);

function classify(error: unknown): FailureCode {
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

async function fetchLimited(
	url: string,
	maxBytes: number,
	accept: string,
	/** HTML only needs its head, so a large page is truncated instead of dropped. */
	truncate = false
): Promise<
	{ ok: true; bytes: Uint8Array; contentType: string } | { ok: false; reason: FailureCode }
> {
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
	if (!response.ok || !response.body) return { ok: false, reason: 'http' };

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
	return { ok: true, bytes, contentType: response.headers.get('content-type') ?? '' };
}

/**
 * Servers often serve icons as application/octet-stream, so the bytes decide.
 * Returns the mime type to store, or null if this is not an image we can show.
 */
function sniffImage(bytes: Uint8Array, contentType: string): string | null {
	const starts = (...signature: number[]) => signature.every((byte, i) => bytes[i] === byte);

	if (starts(0x89, 0x50, 0x4e, 0x47)) return 'image/png';
	if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg';
	if (starts(0x47, 0x49, 0x46, 0x38)) return 'image/gif';
	if (starts(0x00, 0x00, 0x01, 0x00)) return 'image/x-icon';
	if (starts(0x52, 0x49, 0x46, 0x46)) return 'image/webp';

	const head = new TextDecoder().decode(bytes.subarray(0, 256)).trimStart().toLowerCase();
	if (head.startsWith('<svg') || (head.startsWith('<?xml') && head.includes('<svg'))) {
		return 'image/svg+xml';
	}

	const mime = contentType.split(';')[0].trim().toLowerCase();
	return mime.startsWith('image/') ? mime : null;
}

type Candidate = { url: string; score: number };

function parseSizes(sizes: string | undefined): number {
	if (!sizes) return 0;
	if (sizes.toLowerCase().includes('any')) return 512;
	const match = sizes.match(/(\d+)\s*[x×]\s*(\d+)/i);
	return match ? Number(match[1]) : 0;
}

function attribute(tag: string, name: string): string | undefined {
	const match = tag.match(new RegExp(`\\b${name}\\s*=\\s*("([^"]*)"|'([^']*)'|([^\\s>]+))`, 'i'));
	return match ? (match[2] ?? match[3] ?? match[4]) : undefined;
}

/** Extracts the page title and every declared icon, best guess first. */
export function parseHtml(html: string, baseUrl: string): { title: string | null; icons: Candidate[] } {
	const titleMatch = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
	const title = titleMatch
		? titleMatch[1].replace(/\s+/g, ' ').trim().slice(0, 120) || null
		: null;

	const icons: Candidate[] = [];
	for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
		const rel = attribute(tag, 'rel')?.toLowerCase();
		if (!rel?.includes('icon')) continue;
		const href = attribute(tag, 'href');
		if (!href) continue;

		let resolved: string;
		try {
			resolved = new URL(href, baseUrl).toString();
		} catch {
			continue;
		}

		const size = parseSizes(attribute(tag, 'sizes'));
		let score = size;
		// Scalable icons beat any raster size, and Apple touch icons are the
		// most reliably high-resolution thing most sites ship.
		if (resolved.toLowerCase().endsWith('.svg')) score = 900;
		if (rel.includes('apple-touch-icon')) score += 1000;
		icons.push({ url: resolved, score });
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

/**
 * Fetches title and favicon for a URL and caches the icon per origin, so a
 * second link to the same host costs no extra request.
 */
export async function resolveSite(
	url: string,
	options: { force?: boolean } = {}
): Promise<SiteMetadata> {
	const origin = originOf(url);
	if (!origin) return { title: null, iconId: null, iconHash: null, error: 'network' };

	const cached = findIconByOrigin(origin);
	const expired = cached && !cached.hash && Date.now() / 1000 - cached.fetchedAt > FAILURE_TTL;
	// A cert failure recorded before LINKIFY_INSECURE_TLS was switched on is
	// worth retrying immediately instead of waiting out the failure TTL.
	const nowTrusted = cached?.error === 'cert' && insecureTls();

	if (cached && !options.force && !expired && !nowTrusted) {
		return {
			title: null,
			iconId: cached.id,
			iconHash: cached.hash,
			error: cached.error as FailureCode | null
		};
	}

	const page = await fetchLimited(url, HTML_LIMIT, 'text/html,application/xhtml+xml', true);
	const html = page.ok ? new TextDecoder('utf-8', { fatal: false }).decode(page.bytes) : '';
	const parsed = html ? parseHtml(html, url) : { title: null, icons: [] as Candidate[] };

	// The page itself failing is the most informative error we have; a later
	// 404 on /favicon.ico would only mask a cert or DNS problem.
	let reason: FailureCode = page.ok ? 'no-icon' : page.reason;

	const candidates = [...parsed.icons, { url: `${origin}/favicon.ico`, score: -1 }];
	for (const candidate of candidates.slice(0, 5)) {
		const result = await fetchLimited(candidate.url, ICON_LIMIT, 'image/*');
		if (!result.ok) {
			if (page.ok) reason = result.reason;
			continue;
		}
		if (result.bytes.length === 0) continue;

		const mime = sniffImage(result.bytes, result.contentType);
		if (!mime) continue;

		const hash = createHash('sha256').update(result.bytes).digest('hex').slice(0, 32);
		const iconId = upsertIcon(origin, { hash, mime, data: result.bytes });
		return { title: parsed.title, iconId, iconHash: hash, error: null };
	}

	// Remember the failure so a broken host is not re-fetched on every save.
	const iconId = upsertIcon(origin, null, reason);
	return { title: parsed.title, iconId, iconHash: null, error: reason };
}
