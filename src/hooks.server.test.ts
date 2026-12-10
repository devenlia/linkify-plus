import { isRedirect, type RequestEvent } from '@sveltejs/kit';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { handle } from './hooks.server';
import { setLocale } from '#lib/i18n/index.ts';
import { createSessionToken, SESSION_COOKIE } from '#lib/server/auth.ts';
import { thrown } from './test/helpers';

function run(path: string, { method = 'GET', cookie }: { method?: string; cookie?: string } = {}) {
	const url = new URL(path, 'http://links.lan');
	const event = {
		url,
		request: new Request(url, { method }),
		cookies: { get: (name: string) => (name === SESSION_COOKIE ? cookie : undefined) },
		locals: {}
	} as unknown as RequestEvent;
	const resolve = vi.fn(async () => new Response('page'));
	return { event, resolve, result: () => handle({ event, resolve }) };
}

describe('without a password', () => {
	it('lets everything through', async () => {
		const { event, resolve, result } = run('/', { method: 'POST' });
		expect(await (await result()).text()).toBe('page');
		expect(resolve).toHaveBeenCalled();
		expect(event.locals.authed).toBe(true);
	});
});

describe('with a password', () => {
	beforeEach(() => {
		vi.stubEnv('LINKIFY_PASSWORD', 'hunter2');
	});

	it('sends a page visit to the login, remembering where it was going', async () => {
		const error = await thrown(run('/?q=grafana').result);
		expect(isRedirect(error) && error.status).toBe(303);
		expect(isRedirect(error) && error.location).toBe('/login?redirectTo=%2F%3Fq%3Dgrafana');
	});

	it('refuses form actions', async () => {
		const { resolve, result } = run('/?/deleteLink', { method: 'POST' });
		expect((await result()).status).toBe(401);
		expect(resolve).not.toHaveBeenCalled();
	});

	it('answers API calls with a 401 instead of the login page', async () => {
		const response = await run('/api/icons?q=server').result();
		expect(response.status).toBe(401);
		expect(await response.json()).toEqual({ error: 'Unauthorized' });
	});

	it.each(['/login', '/login?redirectTo=%2F', '/health'])('keeps %s public', async (path) => {
		const { resolve, result } = run(path);
		await result();
		expect(resolve).toHaveBeenCalled();
	});

	it('does not treat look-alike paths as public', async () => {
		const error = await thrown(run('/loginx').result);
		expect(isRedirect(error)).toBe(true);
	});

	it('lets a valid session through', async () => {
		const { event, resolve, result } = run('/?/deleteLink', {
			method: 'POST',
			cookie: createSessionToken()
		});
		await result();
		expect(resolve).toHaveBeenCalled();
		expect(event.locals.authed).toBe(true);
	});

	it('rejects a forged session', async () => {
		const response = await run('/api/logos', { cookie: `9999999999.${'0'.repeat(64)}` }).result();
		expect(response.status).toBe(401);
	});
});

describe('language', () => {
	afterEach(() => {
		vi.unstubAllEnvs();
		setLocale('en');
	});

	async function renderedLang() {
		const { event, resolve, result } = run('/health');
		await result();
		const options = resolve.mock.calls[0][1 as never] as {
			transformPageChunk: (input: { html: string; done: boolean }) => string;
		};
		const html = options.transformPageChunk({ html: '<html lang="%linkify.lang%">', done: true });
		return { html, lang: event.locals.lang };
	}

	it('renders English by default', async () => {
		vi.stubEnv('LINKIFY_LANG', undefined);
		expect(await renderedLang()).toEqual({ html: '<html lang="en">', lang: 'en' });
	});

	it('follows LINKIFY_LANG', async () => {
		vi.stubEnv('LINKIFY_LANG', 'de');
		expect(await renderedLang()).toEqual({ html: '<html lang="de">', lang: 'de' });
	});
});
