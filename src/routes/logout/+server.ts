import { redirect } from '@sveltejs/kit';
import { COOKIE_PATH, SESSION_COOKIE } from '$lib/server/auth';

export const POST = ({ cookies }) => {
	cookies.delete(SESSION_COOKIE, { path: COOKIE_PATH });
	redirect(303, '/login');
};
