import { fail, redirect } from '@sveltejs/kit';
import {
	allowLoginAttempt,
	authEnabled,
	checkPassword,
	cookieOptions,
	createSessionToken,
	safeRedirectTarget,
	SESSION_COOKIE
} from '#lib/server/auth.ts';
import { t } from '#lib/i18n/index.ts';
import type { Actions, PageServerLoad } from './$types';

export const load: PageServerLoad = ({ locals, url }) => {
	if (locals.authed) redirect(303, safeRedirectTarget(url.searchParams.get('redirectTo')));
	return {};
};

export const actions: Actions = {
	default: async ({ request, cookies, url, getClientAddress }) => {
		if (!authEnabled()) redirect(303, '/');

		if (!allowLoginAttempt(getClientAddress())) {
			return fail(429, { error: t.login.throttled });
		}

		const data = await request.formData();
		const password = String(data.get('password') ?? '');

		// Deliberately never echoes the submitted password back to the client.
		if (!checkPassword(password)) {
			return fail(401, { error: t.login.wrong });
		}

		cookies.set(SESSION_COOKIE, createSessionToken(), cookieOptions(url));
		redirect(303, safeRedirectTarget(url.searchParams.get('redirectTo')));
	}
};
