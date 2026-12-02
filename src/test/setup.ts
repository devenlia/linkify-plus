import { vi } from 'vitest';

// SvelteKit's `$env/dynamic/private` is a snapshot taken when the dev server
// boots, so neither `test.env` nor `vi.stubEnv` would reach it. Pointing it at
// the live `process.env` lets each test switch auth, TLS and the database path.
vi.mock('$env/dynamic/private', () => ({ env: process.env }));
