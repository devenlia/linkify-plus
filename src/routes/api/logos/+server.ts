import { json } from '@sveltejs/kit';
import { searchLogos } from '#lib/server/logos.ts';
import type { RequestHandler } from './$types';

/**
 * Backs the logo picker. Returns names only — the picker loads each logo from
 * /logos/<name>.svg, which the browser then caches.
 */
export const GET: RequestHandler = ({ url }) => {
	const query = (url.searchParams.get('q') ?? '').slice(0, 60);
	return json({ logos: searchLogos(query) });
};
