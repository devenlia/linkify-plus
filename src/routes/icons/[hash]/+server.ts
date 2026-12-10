import { error } from '@sveltejs/kit';
import { getIconBlob } from '#lib/server/db/icons.ts';
import type { RequestHandler } from './$types';

/**
 * Favicons are third-party bytes served from our own origin. An SVG among
 * them can carry script, which would run with the app's cookies for anyone
 * opening `/icons/<hash>` directly. In an <img> scripts never run; these
 * headers make sure a direct visit is just as inert.
 */
const LOCKDOWN = {
	'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox",
	'x-content-type-options': 'nosniff'
};

export const GET: RequestHandler = ({ params }) => {
	const icon = getIconBlob(params.hash);
	if (!icon) error(404, 'Unknown icon');

	// The path is a content hash, so the bytes behind it can never change.
	return new Response(icon.data, {
		headers: {
			...LOCKDOWN,
			'content-type': icon.mime,
			'cache-control': 'public, max-age=31536000, immutable',
			'content-length': String(icon.data.length)
		}
	});
};
