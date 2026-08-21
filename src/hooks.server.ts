import { redirect, type Handle } from '@sveltejs/kit';
import { authEnabled, SESSION_COOKIE, verifySessionToken } from '$lib/server/auth';

if (!authEnabled()) {
	console.warn(
		'[linkify] LINKIFY_PASSWORD is not set — the app is reachable without a login. ' +
			'Set it unless the app is already protected by your network.'
	);
}

const PUBLIC_PATHS = ['/login', '/health'];

export const handle: Handle = async ({ event, resolve }) => {
	event.locals.authed = !authEnabled() || verifySessionToken(event.cookies.get(SESSION_COOKIE));

	const isPublic = PUBLIC_PATHS.some(
		(path) => event.url.pathname === path || event.url.pathname.startsWith(`${path}/`)
	);

	if (!event.locals.authed && !isPublic) {
		// Every route, including the mutating form actions, is behind this check.
		if (event.request.method !== 'GET') {
			return new Response('Unauthorized', { status: 401 });
		}
		const target = event.url.pathname + event.url.search;
		redirect(303, `/login?redirectTo=${encodeURIComponent(target)}`);
	}

	return resolve(event);
};
