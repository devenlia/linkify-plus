/**
 * Shared helpers for the Vitest suite. Every test file runs in its own process
 * against an in-memory database (see `test.env` in vite.config.ts), so state
 * only has to be reset between the tests of one file.
 */
import { vi } from 'vitest';
import { db } from '#lib/server/db/index.ts';

export function resetDb(): void {
	db.exec(`
		DELETE FROM link_tags;
		DELETE FROM links;
		DELETE FROM tags;
		DELETE FROM icons;
		DELETE FROM categories;
	`);
}

export function formData(fields: Record<string, string>): FormData {
	const data = new FormData();
	for (const [key, value] of Object.entries(fields)) data.set(key, value);
	return data;
}

export function postRequest(url: string, fields: Record<string, string>): Request {
	return new Request(url, { method: 'POST', body: formData(fields) });
}

/** The shape SvelteKit's `fail()` returns, without importing its class. */
export type Failure = { status: number; data: Record<string, unknown> };

export function isFailure(value: unknown): value is Failure {
	return typeof value === 'object' && value !== null && 'status' in value && 'data' in value;
}

/** Runs `fn` and returns what it threw, for SvelteKit's `redirect()`/`error()`. */
export async function thrown(fn: () => unknown): Promise<unknown> {
	try {
		await fn();
	} catch (error) {
		return error;
	}
	throw new Error('Expected the call to throw');
}

type Route =
	| Response
	| Error
	| ((init: RequestInit | undefined) => Response | Error | Promise<Response | Error>);

/** A minimal PNG signature, enough for the sniffer to accept it as an image. */
export const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
export const SVG = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1 1"/>';

export function html(body: string, init: ResponseInit = {}): Response {
	return new Response(body, { headers: { 'content-type': 'text/html' }, ...init });
}

export function image(bytes: Uint8Array<ArrayBuffer> | string, type = 'image/png'): Response {
	return new Response(bytes, { headers: { 'content-type': type } });
}

/** A response that claims to have been reached through a redirect. */
export function redirected(response: Response, finalUrl: string): Response {
	Object.defineProperty(response, 'url', { value: finalUrl });
	return response;
}

/** A network error shaped like undici's: the reason sits in `cause.code`. */
export function networkError(code: string): Error {
	return Object.assign(new TypeError('fetch failed'), { cause: { code } });
}

/**
 * Replaces the global fetch with a table of URL → response. Unknown URLs get a
 * 404. Returns the mock so tests can inspect which URLs were requested.
 */
export function mockFetch(routes: Record<string, Route>) {
	const mock = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
		const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
		const route = routes[url];
		const result = typeof route === 'function' ? await route(init) : route;
		if (result instanceof Error) throw result;
		if (!result) return new Response('not found', { status: 404 });
		// A Response body can only be read once; hand out a copy every time,
		// keeping a redirect target set with `redirected()`.
		const copy = result.clone();
		if (result.url) Object.defineProperty(copy, 'url', { value: result.url });
		return copy;
	});
	vi.stubGlobal('fetch', mock);
	return {
		mock,
		/** Every URL fetched so far, in order. */
		urls: () => mock.mock.calls.map(([input]) => String(input))
	};
}
