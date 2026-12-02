import { defineConfig, devices } from '@playwright/test';

const PORT = 4173;
const BASE_URL = `http://127.0.0.1:${PORT}`;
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
		locale: 'de-DE',
		trace: 'off',
		screenshot: 'only-on-failure'
	},

	projects: [
		{ name: 'setup', testMatch: /auth\.setup\.ts/ },
		{
			name: 'chromium',
			use: { ...devices['Desktop Chrome'], storageState: AUTH_STATE },
			dependencies: ['setup']
		}
	],

	webServer: {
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
	}
});
