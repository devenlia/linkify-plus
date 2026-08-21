import { error, json } from '@sveltejs/kit';
import { normalizeUrl, resolveSite } from '$lib/server/favicon';
import type { RequestHandler } from './$types';

/** Powers the live title/icon preview while typing a URL in the link dialog. */
export const GET: RequestHandler = async ({ url }) => {
	const target = normalizeUrl(url.searchParams.get('url') ?? '');
	if (!target) error(400, 'Invalid URL');

	const site = await resolveSite(target);
	return json({ url: target, title: site.title, iconHash: site.iconHash, error: site.error });
};
