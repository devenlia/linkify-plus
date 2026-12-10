import { json, redirect } from '@sveltejs/kit';
import type { Handle } from '@sveltejs/kit/hooks';
import { authEnabled, SESSION_COOKIE, verifySessionToken } from '#lib/server/auth.ts';
// Imported here so the TLS setting is applied at boot rather than on the first
// favicon lookup, and so the warning shows up in the startup log.
import { insecureTls } from '#lib/server/favicon.ts';
import { applyConfiguredLocale } from '#lib/server/locale.ts';

// At boot, so an unsupported LINKIFY_LANG is reported in the startup log.
applyConfiguredLocale();

if (insecureTls()) {
	console.warn('[linkify] LINKIFY_INSECURE_TLS=1 — TLS certificates are not verified.');
}

if (!authEnabled()) {
	console.warn(
		'[linkify] LINKIFY_PASSWORD is not set — the app is reachable without a login. ' +
			'Set it unless the app is already protected by your network.'
	);
}

const PUBLIC_PATHS = ['/login', '/health'];

const matches = (pathname: string, path: string): boolean =>
	pathname === path || pathname.startsWith(`${path}/`);

export const handle: Handle = async ({ event, resolve }) => {
	// Cheap, and keeps the server-side messages in step with the environment.
	const lang = applyConfiguredLocale();
	event.locals.lang = lang;
	event.locals.authed = !authEnabled() || verifySessionToken(event.cookies.get(SESSION_COOKIE));

	const { pathname } = event.url;
	const isPublic = PUBLIC_PATHS.some((path) => matches(pathname, path));

	if (!event.locals.authed && !isPublic) {
		// Every route, including the mutating form actions, is behind this check.
		// The JSON endpoints are called by fetch, where a redirect to an HTML
		// login page would only surface as a confusing parse error.
		if (event.request.method !== 'GET' || matches(pathname, '/api')) {
			return json({ error: 'Unauthorized' }, { status: 401 });
		}
		const target = pathname + event.url.search;
		redirect(303, `/login?redirectTo=${encodeURIComponent(target)}`);
	}

	return resolve(event, {
		transformPageChunk: ({ html }) => html.replace('%linkify.lang%', lang)
	});
};
