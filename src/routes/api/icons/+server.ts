import { json } from '@sveltejs/kit';
import { searchIcons, type IconSet } from '#lib/server/icons.ts';
import type { RequestHandler } from './$types';

const SETS: IconSet[] = ['all', 'lucide', 'simple-icons'];

/**
 * Backs the icon picker. Behind the auth hook like every other non-public
 * route, and capped at 120 results so a single-letter query stays small.
 */
export const GET: RequestHandler = ({ url }) => {
	const query = (url.searchParams.get('q') ?? '').slice(0, 60);
	const raw = url.searchParams.get('set') ?? 'all';
	const set = SETS.includes(raw as IconSet) ? (raw as IconSet) : 'all';

	return json({ icons: searchIcons(query, set) });
};
