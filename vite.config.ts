import adapter from '@sveltejs/adapter-node';
import { sveltekit } from '@sveltejs/kit/vite';
import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	plugins: [
		tailwindcss(),
		sveltekit({
			compilerOptions: {
				// Force runes mode for the project, except for libraries. Can be removed in svelte 6.
				runes: ({ filename }) =>
					filename.split(/[/\\]/).includes('node_modules') ? undefined : true
			},

			adapter: adapter()
		})
	],

	test: {
		// Unit and integration tests live next to the code. Browser tests are
		// Playwright's (`tests/e2e`, `*.spec.ts`) and never run under Vitest.
		include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
		environment: 'node',
		setupFiles: ['src/test/setup.ts'],
		// Every test file gets its own process, so each one starts with a fresh
		// in-memory database and fresh module state (rate limiter, caches).
		env: {
			LINKIFY_DB: ':memory:',
			LINKIFY_PASSWORD: '',
			LINKIFY_SECRET: '',
			LINKIFY_INSECURE_TLS: ''
		},
		unstubEnvs: true,
		unstubGlobals: true,
		restoreMocks: true
	}
});
