import { isRedirect, type Cookies, type RequestEvent } from '@sveltejs/kit';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as click } from './api/click/+server';
import { GET as icons } from './api/icons/+server';
import { GET as logos } from './api/logos/+server';
import { GET as metadata } from './api/metadata/+server';
import { GET as exportBackup } from './export/+server';
import { GET as health } from './health/+server';
import { GET as iconBlob } from './icons/[hash]/+server';
import { actions as loginActions, load as loginLoad } from './login/+page.server';
import { POST as logout } from './logout/+server';
import { SESSION_COOKIE, verifySessionToken } from '#lib/server/auth.ts';
import { upsertIcon } from '#lib/server/db/icons.ts';
import { createLink, getLink } from '#lib/server/db/links.ts';
import { isFailure, mockFetch, postRequest, resetDb, thrown } from '../test/helpers';

// Each handler expects the RequestEvent of its own route; the tests only fill
// in the fields that handler reads.
const event = (fields: Partial<RequestEvent>) => fields as never;
const get = (path: string) => event({ url: new URL(path, 'http://links.lan') });

beforeEach(() => {
	resetDb();
	mockFetch({});
});

describe('/health', () => {
	it('answers', async () => {
		expect(await health().json()).toEqual({ status: 'ok' });
	});
});

describe('/icons/[hash]', () => {
	it('serves the blob with an immutable cache', async () => {
		upsertIcon('https://a.lan', { hash: 'abc', mime: 'image/png', data: new Uint8Array([1, 2]) });
		const response = await iconBlob(event({ params: { hash: 'abc' } } as never));
		expect(response.headers.get('content-type')).toBe('image/png');
		expect(response.headers.get('cache-control')).toContain('immutable');
		expect(new Uint8Array(await response.arrayBuffer())).toEqual(new Uint8Array([1, 2]));
	});

	it('locks down third-party SVG opened directly', async () => {
		// A favicon is someone else's file served from our origin; without
		// these headers an SVG with a <script> ran with the app's cookies.
		upsertIcon('https://evil.lan', {
			hash: 'svg',
			mime: 'image/svg+xml',
			data: new TextEncoder().encode('<svg><script>alert(1)</script></svg>')
		});
		const response = await iconBlob(event({ params: { hash: 'svg' } } as never));
		expect(response.headers.get('content-security-policy')).toMatch(/default-src 'none'.*sandbox/);
		expect(response.headers.get('x-content-type-options')).toBe('nosniff');
	});

	it('404s for an unknown hash', async () => {
		const error = (await thrown(() => iconBlob(event({ params: { hash: 'nope' } } as never)))) as {
			status: number;
		};
		expect(error.status).toBe(404);
	});
});

describe('/api/click', () => {
	it('counts a click', async () => {
		const id = createLink({
			name: 'A',
			url: 'https://a.lan/',
			categoryId: null,
			description: null,
			iconOverride: null,
			tags: []
		});
		await click(event({ request: new Request('http://links.lan/api/click', { method: 'POST', body: String(id) }) }));
		expect(getLink(id)?.clickCount).toBe(1);
	});

	it('ignores garbage', async () => {
		const response = await click(
			event({ request: new Request('http://links.lan/api/click', { method: 'POST', body: 'DROP TABLE' }) })
		);
		expect(response.status).toBe(200);
	});
});

describe('/api/icons and /api/logos', () => {
	it('search the bundled sets', async () => {
		const found = await (await icons(get('/api/icons?q=server&set=lucide'))).json();
		expect(found.icons[0].id).toBe('lucide:server');

		const fallback = await (await icons(get('/api/icons?q=server&set=bogus'))).json();
		expect(fallback.icons.length).toBeGreaterThan(0);

		const logoHits = await (await logos(get('/api/logos?q=jellyfin'))).json();
		expect(logoHits.logos[0]).toBe('jellyfin');
	});
});

describe('/api/metadata', () => {
	it('refuses an invalid URL', async () => {
		const error = (await thrown(() => metadata(get('/api/metadata?url=ftp://x')))) as {
			status: number;
		};
		expect(error.status).toBe(400);
	});

	it('returns the normalised URL with title and icon', async () => {
		mockFetch({ 'https://grafana.lan/': new Response('<title>Grafana</title>') });
		const body = await (await metadata(get('/api/metadata?url=grafana.lan'))).json();
		expect(body).toEqual({ url: 'https://grafana.lan/', title: 'Grafana', iconHash: null, error: 'no-icon' });
	});
});

describe('/export', () => {
	it('downloads a dated backup that is never cached', async () => {
		const response = await exportBackup(event({}));
		expect(response.headers.get('content-disposition')).toMatch(
			/^attachment; filename="linkify-plus-\d{4}-\d\d-\d\d\.json"$/
		);
		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(await response.json()).toMatchObject({ app: 'linkify-plus', format: 1, links: [] });
	});
});

describe('login', () => {
	it('refuses an oversized body, since anyone can post here', async () => {
		vi.stubEnv('LINKIFY_PASSWORD', 'secret');
		const url = new URL('http://links.lan/login');
		const request = postRequest(url.href, { password: 'x'.repeat(20_000) });
		const error = await thrown(() =>
			loginActions.default(event({ request, url, getClientAddress: () => 'large' }))
		);
		expect(error).toMatchObject({ status: 413 });
	});

	const cookies = () => {
		const jar = new Map<string, string>();
		return {
			jar,
			api: {
				set: vi.fn((name: string, value: string) => jar.set(name, value)),
				delete: vi.fn((name: string) => jar.delete(name)),
				get: (name: string) => jar.get(name)
			} as unknown as Cookies
		};
	};

	const submit = (password: string, redirectTo = '', ip = '10.0.0.1') => {
		const { jar, api } = cookies();
		const url = new URL(`http://links.lan/login${redirectTo ? `?redirectTo=${encodeURIComponent(redirectTo)}` : ''}`);
		const run = () =>
			loginActions.default(
				event({
					request: postRequest(url.href, { password }),
					cookies: api,
					url,
					getClientAddress: () => ip
				}) as never
			);
		return { jar, run };
	};

	beforeEach(() => {
		vi.stubEnv('LINKIFY_PASSWORD', 'hunter2');
	});

	it('sets a session cookie and redirects to the requested page', async () => {
		const { jar, run } = submit('hunter2', '/?q=media', '10.0.0.10');
		const error = await thrown(run);
		expect(isRedirect(error) && error.location).toBe('/?q=media');
		expect(verifySessionToken(jar.get(SESSION_COOKIE))).toBe(true);
	});

	it('never redirects to another host', async () => {
		const { run } = submit('hunter2', '/\\evil.com', '10.0.0.11');
		const error = await thrown(run);
		expect(isRedirect(error) && error.location).toBe('/');
	});

	it('rejects a wrong password', async () => {
		const { jar, run } = submit('wrong', '', '10.0.0.12');
		const result = await run();
		expect(isFailure(result) && result.status).toBe(401);
		expect(jar.size).toBe(0);
	});

	it('throttles guessing', async () => {
		for (let i = 0; i < 10; i++) await submit('wrong', '', '10.0.0.13').run();
		const result = await submit('hunter2', '', '10.0.0.13').run();
		expect(isFailure(result) && result.status).toBe(429);
	});

	it('sends a logged-in visitor on, but only to a local path', () => {
		const run = (target: string) =>
			thrown(() =>
				loginLoad(
					event({
						locals: { authed: true, lang: 'en' },
						url: new URL(`http://links.lan/login?redirectTo=${encodeURIComponent(target)}`)
					}) as never
				)
			);
		return Promise.all([
			run('/x').then((error) => expect(isRedirect(error) && error.location).toBe('/x')),
			run('//evil.com').then((error) => expect(isRedirect(error) && error.location).toBe('/'))
		]);
	});
});

describe('logout', () => {
	it('drops the session cookie', async () => {
		const remove = vi.fn();
		const error = await thrown(() => logout(event({ cookies: { delete: remove } as never }) as never));
		expect(remove).toHaveBeenCalledWith(SESSION_COOKIE, { path: '/' });
		expect(isRedirect(error) && error.location).toBe('/login');
	});
});
