import { vi } from 'vitest';

// `$app/env/private` exports values read once at startup, so neither `test.env`
// nor `vi.stubEnv` would reach them. Reading the live `process.env` on every
// access lets each test switch auth, TLS and the database path.
vi.mock('$app/env/private', () => ({
	get LINKIFY_PASSWORD() {
		return process.env.LINKIFY_PASSWORD;
	},
	get LINKIFY_SECRET() {
		return process.env.LINKIFY_SECRET;
	},
	get LINKIFY_DB() {
		return process.env.LINKIFY_DB;
	},
	get LINKIFY_LANG() {
		return process.env.LINKIFY_LANG;
	},
	get LINKIFY_INSECURE_TLS() {
		return process.env.LINKIFY_INSECURE_TLS;
	}
}));
