import { error, json } from '@sveltejs/kit';
import { normalizeUrl, resolveSite } from '#lib/server/favicon.ts';
import type { RequestHandler } from './$types';

/** Powers the live title/icon preview while typing a URL in the link dialog. */
export const GET: RequestHandler = async ({ url }) => {
	const target = normalizeUrl(url.searchParams.get('url') ?? '');
	if (!target) error(400, 'Invalid URL');

	// The dialog only uses the title to fill an empty name field.
	const site = await resolveSite(target, { title: url.searchParams.get('title') !== '0' });
	return json({ url: target, title: site.title, iconHash: site.iconHash, error: site.error });
};
