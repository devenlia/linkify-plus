import { authEnabled } from '#lib/server/auth.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	authed: locals.authed,
	authEnabled: authEnabled(),
	lang: locals.lang
});
