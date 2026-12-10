import { json } from '@sveltejs/kit';
import { registerClick } from '#lib/server/db/links.ts';
import type { RequestHandler } from './$types';

/** Target of navigator.sendBeacon, so opening a link is never delayed. */
export const POST: RequestHandler = async ({ request }) => {
	const id = Number(await request.text());
	if (Number.isInteger(id) && id > 0) registerClick(id);
	return json({ ok: true });
};
