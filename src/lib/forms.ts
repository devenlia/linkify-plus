import type { ActionResult } from '$app/forms';
import { t } from './i18n/index.ts';

/**
 * The message to show for an action result that did not succeed, or null when
 * it did. Covers more than `fail()`: a dropped connection, a server error and
 * an expired session all arrive as `error`, and treating those as success
 * would close the dialog and throw the user's input away.
 */
export function resultError(result: ActionResult, fallback = t.common.saveFailed): string | null {
	if (result.type === 'failure') {
		const message = (result.data as { error?: unknown } | undefined)?.error;
		return typeof message === 'string' && message ? message : fallback;
	}
	if (result.type === 'error') {
		const status = (result as { status?: number }).status;
		if (status === 401) return t.common.sessionExpired;
		// No status at all: the request never got an answer.
		if (status === undefined) return t.common.unreachable;
		return fallback;
	}
	return null;
}
