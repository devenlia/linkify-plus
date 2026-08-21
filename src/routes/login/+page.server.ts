import { fail, redirect } from '@sveltejs/kit';
import {
	allowLoginAttempt,
	authEnabled,
	checkPassword,
	cookieOptions,
	createSessionToken,
	SESSION_COOKIE
} from '$lib/server/auth';
import type { Actions, PageServerLoad } from './$types';

/** Only same-origin paths, so `redirectTo` cannot be used as an open redirect. */
function safeTarget(value: string | null): string {
	if (!value || !value.startsWith('/') || value.startsWith('//')) return '/';
	return value;
}

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.authed) redirect(303, safeTarget(url.searchParams.get('redirectTo')));
	return {};
};

export const actions: Actions = {
	default: async ({ request, cookies, url, getClientAddress }) => {
		if (!authEnabled()) redirect(303, '/');

		if (!allowLoginAttempt(getClientAddress())) {
			return fail(429, { error: 'Zu viele Versuche. Bitte kurz warten.' });
		}

		const data = await request.formData();
		const password = String(data.get('password') ?? '');

		// Deliberately never echoes the submitted password back to the client.
		if (!checkPassword(password)) {
			return fail(401, { error: 'Falsches Passwort.' });
		}

		cookies.set(SESSION_COOKIE, createSessionToken(), cookieOptions(url));
		redirect(303, safeTarget(url.searchParams.get('redirectTo')));
	}
};
