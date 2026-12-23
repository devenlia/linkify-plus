import { describe, expect, it } from 'vitest';
import { bestHit, searchLinks } from './search.ts';
import type { Link } from './types.ts';

let nextId = 1;
const make = (name: string, fields: Partial<Link> = {}): Link => ({
	id: nextId++,
	categoryId: null,
	name,
	url: 'https://example.test/',
	description: null,
	iconHash: null,
	iconOverride: null,
	sortIndex: 0,
	clickCount: 0,
	lastOpenedAt: null,
	tags: [],
	...fields
});

/** Names of the links found, in the order given. */
const found = (links: Link[], query: string, tags: string[] = []): string[] => {
	const scores = searchLinks(links, query, tags);
	return links.filter((link) => scores.has(link.id)).map((link) => link.name);
};
/** Name of the link Enter opens. */
const best = (links: Link[], query: string, tags: string[] = []): string | undefined => {
	const scores = searchLinks(links, query, tags);
	const hits = links.filter((link) => scores.has(link.id));
	return hits[bestHit(hits, scores)]?.name;
};

const grafana = make('Grafana', {
	url: 'https://grafana.home.lan/',
	description: 'Dashboards für alles',
	tags: ['Monitoring', 'ops']
});

describe('searchLinks', () => {
	it('finds everything without a filter', () => {
		expect(found([grafana], '')).toEqual(['Grafana']);
		expect(found([grafana], '   ')).toEqual(['Grafana']);
	});

	it.each(['GRAF', 'home.lan', 'https://grafana', 'dashboards', 'monitoring'])(
		'searches name, URL, description and tags: %s',
		(query) => expect(found([grafana], query)).toEqual(['Grafana'])
	);

	it('needs every word to match somewhere', () => {
		expect(found([grafana], 'grafana ops')).toEqual(['Grafana']);
		expect(found([grafana], 'grafana media')).toEqual([]);
	});

	it('needs every selected tag', () => {
		expect(found([grafana], '', ['ops', 'Monitoring'])).toEqual(['Grafana']);
		expect(found([grafana], '', ['ops', 'media'])).toEqual([]);
		expect(found([grafana], 'grafana', ['media'])).toEqual([]);
	});

	it('ignores accents, spaces and punctuation in names', () => {
		const links = [make('Pi-hole'), make('Home Assistant'), make('Übersicht')];
		expect(found(links, 'pihole')).toEqual(['Pi-hole']);
		expect(found(links, 'homeassistant')).toEqual(['Home Assistant']);
		expect(found(links, 'ubersicht')).toEqual(['Übersicht']);
		expect(found([make('Pihole')], 'pi-hole')).toEqual(['Pihole']);
		// Letters that only meet across a word boundary are not a match.
		expect(found(links, 'eass')).toEqual([]);
	});

	it('copes with a query of punctuation only', () => {
		expect(found([make('C++'), make('Plex')], '++')).toEqual(['C++']);
		expect(found([make('Plex')], '++')).toEqual([]);
	});
});

describe('typos', () => {
	const links = [make('Jellyfin'), make('Vaultwarden'), make('Wifi'), make('Proxmox', { tags: ['Virtualisierung'] })];

	it.each([
		['jelyfin', 'Jellyfin'], // missing letter
		['jellyfinn', 'Jellyfin'], // extra letter
		['jellxfin', 'Jellyfin'], // wrong letter
		['jlelyfin', 'Jellyfin'], // swapped letters
		['jelyf', 'Jellyfin'], // still typing
		['valtwaden', 'Vaultwarden'], // two in a long word
		['promxox', 'Proxmox'],
		['virtualsierung', 'Proxmox'] // in a tag
	])('forgives %s', (query, name) => expect(found(links, query)).toEqual([name]));

	it('does not guess on short or very different words', () => {
		expect(found(links, 'wiki')).toEqual([]);
		expect(found(links, 'nextcloud')).toEqual([]);
	});

	it('only applies when nothing matches literally', () => {
		const similar = [make('Sonarr'), make('Sonars')];
		expect(found(similar, 'sonarr')).toEqual(['Sonarr']);
		expect(found(similar, 'sonarx')).toEqual(['Sonarr', 'Sonars']);
	});

	it('prefers the name with fewer typos', () => {
		expect(best([make('Vaultwagen'), make('Vaultwarden')], 'vaultwardn')).toBe('Vaultwarden');
	});
});

describe('bestHit', () => {
	it('ranks the name above tags, and tags above URL and description', () => {
		const url = make('In the URL', { url: 'https://plex.home.lan/' });
		const description = make('In the text', { description: 'Requests for Plex' });
		const tag = make('Tagged', { tags: ['plex'] });
		const inside = make('Multiplexer');
		const word = make('My Plex');
		const start = make('Plex Media Server');
		const exact = make('Plex');
		const links = [url, description, tag, inside, word, start, exact];
		for (let count = links.length; count > 1; count--) {
			expect(best(links.slice(0, count), 'plex')).toBe(
				count === 2 ? 'In the URL' : links[count - 1].name
			);
		}
	});

	it('breaks a tie by clicks, then by position', () => {
		const rare = make('Git mirror', { clickCount: 1 });
		const often = make('Gitea', { clickCount: 9 });
		expect(best([rare, often], 'git')).toBe('Gitea');
		expect(best([make('Git A'), make('Git B')], 'git')).toBe('Git A');
		// Clicks never beat a better match.
		expect(best([often, make('Git')], 'git')).toBe('Git');
	});

	it('takes the first link when only tags filter', () => {
		const links = [make('A', { tags: ['ops'] }), make('B', { tags: ['ops'], clickCount: 9 })];
		expect(best(links, '', ['ops'])).toBe('A');
	});
});
