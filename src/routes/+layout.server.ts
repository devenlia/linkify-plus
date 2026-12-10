import { authEnabled } from '#lib/server/auth.ts';
import { readUiSettings } from '#lib/server/ui-settings.ts';
import type { LayoutServerLoad } from './$types';

export const load: LayoutServerLoad = ({ locals, cookies }) => ({
	authed: locals.authed,
	authEnabled: authEnabled(),
	lang: locals.lang,
	// The column view uses the full width, and the header has to line up.
	wide: locals.authed ? readUiSettings(cookies).layout === 'columns' : false
});
