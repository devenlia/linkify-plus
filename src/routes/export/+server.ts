import { createBackup } from '#lib/server/backup.ts';
import type { RequestHandler } from './$types';

export const GET: RequestHandler = () => {
	const date = new Date().toISOString().slice(0, 10);
	return new Response(createBackup(), {
		headers: {
			'content-type': 'application/json',
			'content-disposition': `attachment; filename="linkify-plus-${date}.json"`,
			'cache-control': 'no-store'
		}
	});
};
