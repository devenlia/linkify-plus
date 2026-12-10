import type { ActionResult } from '$app/forms';
import { describe, expect, it } from 'vitest';
import { resultError } from './forms.ts';
import { t } from './i18n/index.ts';

/** The tests build partial results; the function only reads type, status and data. */
const r = (result: object) => result as ActionResult;

describe('resultError', () => {
	it('is null for a success or a redirect', () => {
		expect(resultError(r({ type: 'success', status: 200 }))).toBeNull();
		expect(resultError(r({ type: 'redirect', status: 303, location: '/' }))).toBeNull();
	});

	it('passes the message of a fail() through', () => {
		expect(resultError(r({ type: 'failure', status: 400, data: { error: 'Nope' } }))).toBe('Nope');
	});

	it('falls back when a fail() carries no message', () => {
		expect(resultError(r({ type: 'failure', status: 400 }))).toBe(t.common.saveFailed);
		expect(resultError(r({ type: 'failure', status: 400 }), 'Custom')).toBe('Custom');
	});

	it('treats a server error as a failure, not a success', () => {
		expect(resultError(r({ type: 'error', status: 500, error: new Error('boom') }))).toBe(
			t.common.saveFailed
		);
	});

	it('tells an expired session and a lost connection apart', () => {
		expect(resultError(r({ type: 'error', status: 401, error: {} }))).toBe(t.common.sessionExpired);
		expect(resultError(r({ type: 'error', error: new TypeError('Failed to fetch') }))).toBe(
			t.common.unreachable
		);
	});
});
