import { setMissingLinkIcon } from './db/links';
import { resolveSite } from './favicon';

/** Sites asked at the same time. */
const WORKERS = 4;

type Job = { url: string; ids: number[] };

const queue: Job[] = [];
let running = 0;

/** Sites whose icon is still being looked up. */
export const pendingIcons = (): number => queue.length + running;

/**
 * Fetches the favicons of many links in the background. An import can bring
 * hundreds, and with a few unreachable hosts at five seconds each no request
 * could wait for them. Lost on a restart, which "Reload icon" makes up for.
 */
export function queueIcons(links: { id: number; url: string }[]): void {
	const jobs = new Map<string, Job>();
	for (const { id, url } of links) {
		// Icons are cached per origin, so one lookup serves all of its links.
		const { origin } = new URL(url);
		const job = jobs.get(origin);
		if (job) job.ids.push(id);
		else jobs.set(origin, { url, ids: [id] });
	}
	queue.push(...jobs.values());
	while (running < WORKERS && queue.length) void work();
}

async function work(): Promise<void> {
	running++;
	try {
		for (let job = queue.shift(); job; job = queue.shift()) {
			try {
				const { iconId } = await resolveSite(job.url, { title: false });
				for (const id of job.ids) setMissingLinkIcon(id, iconId);
			} catch (error) {
				console.error('[linkify] background icon lookup failed', error);
			}
		}
	} finally {
		running--;
	}
}
