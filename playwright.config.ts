import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;
/** A second instance with LINKIFY_LANG=de, for the language tests. */
const DE_PORT = 4174;
export const DE_BASE_URL = `http://127.0.0.1:${DE_PORT}`;
export const PASSWORD = 'e2e-password';
export const AUTH_STATE = '.e2e/auth.json';

/**
 * Browser tests against the production build (`pnpm test:e2e` builds first).
 * One worker, because every test talks to the same server and database; tests
 * create uniquely named data instead of relying on an empty dashboard.
 */
export default defineConfig({
	testDir: 'tests/e2e',
	outputDir: '.e2e/results',
	fullyParallel: false,
	workers: 1,
	forbidOnly: Boolean(process.env.CI),
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? [['github'], ['list']] : 'list',

	use: {
		baseURL: BASE_URL,
		locale: 'en-US',
		trace: 'off',
		screenshot: 'only-on-failure'
	},

	projects: [
		{ name: 'setup', testMatch: /auth\.setup\.ts/ },
		{
			name: 'chromium',
			testIgnore: /i18n\.spec\.ts/,
			use: { ...devices['Desktop Chrome'], storageState: AUTH_STATE },
			dependencies: ['setup']
		},
		{
			name: 'german',
			testMatch: /i18n\.spec\.ts/,
			use: { ...devices['Desktop Chrome'], baseURL: DE_BASE_URL, locale: 'de-DE' }
		}
	],

	webServer: [
		{
			command: 'node scripts/e2e-server.mjs',
			url: `${BASE_URL}/health`,
			reuseExistingServer: false,
			timeout: 30_000,
			env: {
				PORT: String(PORT),
				HOST: '127.0.0.1',
				ORIGIN: BASE_URL,
				LINKIFY_PASSWORD: PASSWORD,
				LINKIFY_SECRET: 'e2e-secret'
			}
		},
		{
			command: 'node scripts/e2e-server.mjs',
			url: `${DE_BASE_URL}/health`,
			reuseExistingServer: false,
			timeout: 30_000,
			env: {
				PORT: String(DE_PORT),
				HOST: '127.0.0.1',
				ORIGIN: DE_BASE_URL,
				LINKIFY_PASSWORD: PASSWORD,
				LINKIFY_SECRET: 'e2e-secret',
				LINKIFY_LANG: 'de',
				E2E_DB_DIR: 'db-de'
			}
		}
	]
});
