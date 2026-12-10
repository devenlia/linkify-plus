import { authEnabled } from '#lib/server/auth.ts';
import { getUiSettings } from '#lib/server/db/settings.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals }) => ({
	authed: locals.authed,
	authEnabled: authEnabled(),
	lang: locals.lang,
	// The column view uses the full width, and the header has to line up.
	wide: locals.authed ? getUiSettings().layout === 'columns' : false
});
