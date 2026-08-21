import { error } from '@sveltejs/kit';
import { getIconBlob } from '$lib/server/db/icons';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = ({ params }) => {
	const icon = getIconBlob(params.hash);
	if (!icon) error(404, 'Unknown icon');

	// The path is a content hash, so the bytes behind it can never change.
	return new Response(icon.data, {
		headers: {
			'content-type': icon.mime,
			'cache-control': 'public, max-age=31536000, immutable',
			'content-length': String(icon.data.length)
		}
	});
};
