import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
	html,
	image,
	mockFetch,
	networkError,
	PNG,
	redirected,
	resetDb,
	SVG
} from '../../test/helpers';
import { findIconByOrigin, getIconBlob, upsertIcon } from './db/icons';
import {
	classify,
	decodeEntities,
	normalizeUrl,
	parseHtml,
	resolveSite,
	sniffImage
} from './favicon';

beforeEach(resetDb);
afterEach(() => vi.useRealTimers());

describe('normalizeUrl', () => {
	it.each([
		['grafana.lan', 'https://grafana.lan/'],
		['  http://nas.lan:5000/app  ', 'http://nas.lan:5000/app'],
		['https://example.com/a?b=c#d', 'https://example.com/a?b=c#d'],
		['192.168.1.10:8006', 'https://192.168.1.10:8006/']
	])('%s → %s', (input, expected) => {
		expect(normalizeUrl(input)).toBe(expected);
	});

	it.each(['', '   ', 'ftp://files.lan', 'javascript:alert(1)', 'http://', 'https://exa mple.com'])(
		'refuses %j',
		(input) => {
			expect(normalizeUrl(input)).toBeNull();
		}
	);
});

describe('decodeEntities', () => {
	it('decodes named and numeric entities', () => {
		expect(decodeEntities('A &amp; B &ndash; C&#39;s &#x263A; &uuml;')).toBe('A & B – C\'s ☺ ü');
	});

	it('leaves unknown or broken entities alone', () => {
		expect(decodeEntities('&bogus; &#0; & plain')).toBe('&bogus; &#0; & plain');
	});
});

describe('parseHtml', () => {
	const page = 'https://app.lan/dashboard/';

	it('extracts and cleans up the title', () => {
		expect(parseHtml('<title>\n  Grafana &amp;   Co \n</title>', page).title).toBe('Grafana & Co');
		expect(parseHtml('<title>  </title>', page).title).toBeNull();
		expect(parseHtml('<p>no title</p>', page).title).toBeNull();
	});

	it('ranks apple touch icons over SVG over the largest raster icon', () => {
		const { icons } = parseHtml(
			`<link rel="icon" href="/16.png" sizes="16x16">
			 <link rel="icon" href="/64.png" sizes="32x32 64x64">
			 <link rel="icon" type="image/svg+xml" href="/icon?v=2">
			 <link rel="apple-touch-icon" href="/apple.png">`,
			page
		);
		expect(icons.map((icon) => icon.url)).toEqual([
			'https://app.lan/apple.png',
			'https://app.lan/icon?v=2',
			'https://app.lan/64.png',
			'https://app.lan/16.png'
		]);
	});

	it('resolves relative paths against the page, or its <base>', () => {
		expect(parseHtml('<link rel=icon href=fav.png>', page).icons[0].url).toBe(
			'https://app.lan/dashboard/fav.png'
		);
		expect(
			parseHtml('<base href="/static/"><link rel="icon" href="fav.png">', page).icons[0].url
		).toBe('https://app.lan/static/fav.png');
	});

	it("ignores Safari's monochrome mask-icon", () => {
		const { icons } = parseHtml(
			'<link rel="mask-icon" href="/mask.svg" color="#000"><link rel="shortcut icon" href="/favicon.ico">',
			page
		);
		expect(icons.map((icon) => icon.url)).toEqual(['https://app.lan/favicon.ico']);
	});

	it('does not mistake data-rel for rel', () => {
		const { icons } = parseHtml(
			'<link data-rel="icon" rel="stylesheet" href="/style.css"><link rel="preload" data-href="/icon.png" href="/font.woff2">',
			page
		);
		expect(icons).toEqual([]);
	});

	it('skips hrefs that are not http(s)', () => {
		const { icons } = parseHtml(
			'<link rel="icon" href="javascript:alert(1)"><link rel="icon" href="data:image/png;base64,AAAA">',
			page
		);
		expect(icons).toEqual([]);
	});
});

describe('sniffImage', () => {
	const bytes = (...values: number[]) => new Uint8Array([...values, 0, 0, 0, 0, 0, 0, 0, 0]);
	const text = (value: string) => new TextEncoder().encode(value);

	it.each([
		['png', bytes(0x89, 0x50, 0x4e, 0x47), 'image/png'],
		['jpeg', bytes(0xff, 0xd8, 0xff), 'image/jpeg'],
		['gif', bytes(0x47, 0x49, 0x46, 0x38), 'image/gif'],
		['ico', bytes(0x00, 0x00, 0x01, 0x00), 'image/x-icon'],
		['webp', bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50), 'image/webp']
	])('recognises %s by its bytes, whatever the content type', (_, data, mime) => {
		expect(sniffImage(data, 'application/octet-stream')).toBe(mime);
	});

	it('does not take any RIFF file for WebP', () => {
		const wav = bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x41, 0x56, 0x45);
		expect(sniffImage(wav, 'application/octet-stream')).toBeNull();
	});

	it('recognises SVG with or without a prolog', () => {
		expect(sniffImage(text(SVG), 'text/plain')).toBe('image/svg+xml');
		expect(sniffImage(text(`<?xml version="1.0"?>\n${SVG}`), '')).toBe('image/svg+xml');
		expect(sniffImage(text(`<!-- by hand -->${SVG}`), '')).toBe('image/svg+xml');
	});

	it('refuses an HTML page, even one claiming to be an image', () => {
		expect(sniffImage(text('<!doctype html><html></html>'), 'image/x-icon')).toBeNull();
		expect(sniffImage(text('<html><body>404</body></html>'), 'text/html')).toBeNull();
	});

	it('falls back to an image content type for formats it does not know', () => {
		expect(sniffImage(bytes(1, 2, 3), 'image/avif; charset=binary')).toBe('image/avif');
		expect(sniffImage(bytes(1, 2, 3), 'application/octet-stream')).toBeNull();
	});
});

describe('classify', () => {
	it.each([
		[networkError('DEPTH_ZERO_SELF_SIGNED_CERT'), 'cert'],
		[networkError('UNABLE_TO_GET_ISSUER_CERT_LOCALLY'), 'cert'],
		[networkError('ENOTFOUND'), 'dns'],
		[networkError('ECONNREFUSED'), 'refused'],
		[networkError('ERR_SSL_WRONG_VERSION_NUMBER'), 'tls'],
		[Object.assign(new Error('timed out'), { name: 'TimeoutError' }), 'timeout'],
		[new Error('something else'), 'network'],
		[null, 'network']
	])('%o → %s', (error, code) => {
		expect(classify(error)).toBe(code);
	});
});

describe('resolveSite', () => {
	const page = (icons: string, title = 'Grafana') =>
		html(`<html><head><title>${title}</title>${icons}</head></html>`);

	it('fetches title and icon and caches the icon per origin', async () => {
		const { urls } = mockFetch({
			'https://grafana.lan/': page('<link rel="icon" href="/img/fav.png">'),
			'https://grafana.lan/img/fav.png': image(PNG)
		});

		const site = await resolveSite('https://grafana.lan/');
		expect(site).toMatchObject({ title: 'Grafana', error: null });
		expect(site.iconHash).toMatch(/^[0-9a-f]{32}$/);
		expect(getIconBlob(site.iconHash!)?.mime).toBe('image/png');
		expect(urls()).toEqual(['https://grafana.lan/', 'https://grafana.lan/img/fav.png']);
	});

	it('costs no request for a known origin when no title is needed', async () => {
		const { urls } = mockFetch({
			'https://grafana.lan/': page('<link rel="icon" href="/fav.png">'),
			'https://grafana.lan/fav.png': image(PNG)
		});
		const first = await resolveSite('https://grafana.lan/');

		const second = await resolveSite('https://grafana.lan/d/other', { title: false });
		expect(second).toMatchObject({ iconId: first.iconId, iconHash: first.iconHash, title: null });
		expect(urls()).toHaveLength(2);
	});

	it('still reads the title of a second page on a known origin', async () => {
		// Before, a cached origin returned no title, so the second link to a
		// host was always named after the hostname.
		const { urls } = mockFetch({
			'https://grafana.lan/': page('<link rel="icon" href="/fav.png">'),
			'https://grafana.lan/fav.png': image(PNG),
			'https://grafana.lan/d/abc': page('', 'Node Exporter')
		});
		await resolveSite('https://grafana.lan/');

		const second = await resolveSite('https://grafana.lan/d/abc');
		expect(second.title).toBe('Node Exporter');
		expect(urls().slice(2)).toEqual(['https://grafana.lan/d/abc']);
	});

	it('resolves relative icons against the page it was redirected to', async () => {
		const { urls } = mockFetch({
			'http://nas.lan/': redirected(page('<link rel="icon" href="static/icon.png">'), 'http://nas.lan/web/'),
			'http://nas.lan/web/static/icon.png': image(PNG)
		});

		const site = await resolveSite('http://nas.lan/');
		expect(site.error).toBeNull();
		expect(urls()).toContain('http://nas.lan/web/static/icon.png');
	});

	it("tries /favicon.ico of the redirect target's origin too", async () => {
		const { urls } = mockFetch({
			'http://nas.lan/': redirected(page(''), 'https://nas.lan:5001/'),
			'https://nas.lan:5001/favicon.ico': image(PNG, 'image/x-icon')
		});

		const site = await resolveSite('http://nas.lan/');
		expect(site.error).toBeNull();
		expect(urls()).toEqual(['http://nas.lan/', 'https://nas.lan:5001/favicon.ico']);
		// Still cached under the origin the link points at.
		expect(findIconByOrigin('http://nas.lan')?.hash).toBe(site.iconHash);
	});

	it('falls through candidates that are missing or not images', async () => {
		mockFetch({
			'https://app.lan/': page(
				'<link rel="icon" href="/missing.png"><link rel="icon" href="/error-page.png">'
			),
			'https://app.lan/error-page.png': html('<html>oops</html>'),
			'https://app.lan/favicon.ico': image(SVG, 'image/svg+xml')
		});

		const site = await resolveSite('https://app.lan/');
		expect(site.error).toBeNull();
		expect(getIconBlob(site.iconHash!)?.mime).toBe('image/svg+xml');
	});

	it('reports "no icon" when the page works but no icon does', async () => {
		// The 404 on /favicon.ico used to be reported as "the page answered
		// with an error", which sent people looking for a login problem.
		mockFetch({ 'https://app.lan/': page('') });

		const site = await resolveSite('https://app.lan/');
		expect(site).toMatchObject({ title: 'Grafana', iconHash: null, error: 'no-icon' });
	});

	it('reports why the page itself failed', async () => {
		mockFetch({ 'https://gone.lan/': networkError('ENOTFOUND') });
		expect((await resolveSite('https://gone.lan/')).error).toBe('dns');
	});

	it('remembers a failure for a day', async () => {
		vi.useFakeTimers({ toFake: ['Date'] });
		vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
		const { urls } = mockFetch({ 'https://gone.lan/': networkError('ECONNREFUSED') });

		await resolveSite('https://gone.lan/');
		const requests = urls().length;

		// An unreachable host is not retried — not even for the title.
		expect(await resolveSite('https://gone.lan/')).toMatchObject({ error: 'refused' });
		expect(urls()).toHaveLength(requests);

		vi.setSystemTime(new Date('2026-01-02T00:00:01Z'));
		await resolveSite('https://gone.lan/');
		expect(urls().length).toBeGreaterThan(requests);
	});

	it('retries a certificate failure as soon as LINKIFY_INSECURE_TLS is on', async () => {
		upsertIcon('https://selfsigned.lan', null, 'cert');
		const { urls } = mockFetch({
			'https://selfsigned.lan/': page('<link rel="icon" href="/fav.png">'),
			'https://selfsigned.lan/fav.png': image(PNG)
		});

		expect((await resolveSite('https://selfsigned.lan/')).error).toBe('cert');
		expect(urls()).toHaveLength(0);

		vi.stubEnv('LINKIFY_INSECURE_TLS', '1');
		expect((await resolveSite('https://selfsigned.lan/')).error).toBeNull();
	});

	it('refetches on force, but keeps a good icon while the host is down', async () => {
		const routes: Parameters<typeof mockFetch>[0] = {
			'https://app.lan/': page('<link rel="icon" href="/fav.png">'),
			'https://app.lan/fav.png': image(PNG)
		};
		mockFetch(routes);
		const first = await resolveSite('https://app.lan/');

		mockFetch({ 'https://app.lan/': networkError('ECONNREFUSED') });
		const forced = await resolveSite('https://app.lan/', { force: true });
		expect(forced).toMatchObject({ iconHash: first.iconHash, error: 'refused' });
		expect(findIconByOrigin('https://app.lan')).toMatchObject({ hash: first.iconHash, error: null });
	});

	it('gives up on an unparseable URL without a request', async () => {
		const { urls } = mockFetch({});
		expect((await resolveSite('not a url')).error).toBe('network');
		expect(urls()).toEqual([]);
	});
});
