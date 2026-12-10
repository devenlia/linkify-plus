import { defineEnvVars } from '@sveltejs/kit/env';

// All variables are read when the server starts, never inlined at build time,
// so a single image works everywhere. All are optional.
const optional = (value: string | undefined) => value;

export const variables = defineEnvVars({
	LINKIFY_PASSWORD: {
		schema: optional,
		description: 'Login password. Unset means no authentication at all.'
	},
	LINKIFY_SECRET: {
		schema: optional,
		description: 'Session signing secret. Generated into the settings table when unset.'
	},
	LINKIFY_DB: {
		schema: optional,
		description: 'Path to the SQLite file. Defaults to ./data/linkify.db.'
	},
	LINKIFY_LANG: {
		schema: optional,
		description: 'UI language: en (default) or de.'
	},
	LINKIFY_INSECURE_TLS: {
		schema: optional,
		description: 'Set to 1 to accept invalid TLS certificates when fetching favicons.'
	},
	// Dashboard defaults for browsers that have not chosen their own. Invalid
	// values are warned about and fall back, rather than refusing to start.
	LINKIFY_LAYOUT: {
		schema: optional,
		description: 'Default layout: comfortable, compact (default) or columns.'
	},
	LINKIFY_FREQUENT_ROWS: {
		schema: optional,
		description: 'Default rows of "Frequently used": 0, 1 (default) or 2.'
	},
	LINKIFY_ICON_PLATES: {
		schema: optional,
		description: 'Default icon background plates: auto (default) or off.'
	}
});
