/**
 * Icon library for categories, backed by the Iconify icon sets.
 *
 * The sets are bundled rather than fetched from a CDN: the container has to
 * work on a network with no internet access, which is the normal case for the
 * services this dashboard links to. They stay strictly server side — roughly
 * 4.8 MB of path data that no browser should ever download in full. The client
 * only ever sees search results and the handful of icons actually in use.
 */
import type { IconMarkup } from '#lib/types.ts';
import lucideRaw from '@iconify-json/lucide/icons.json?raw';
import simpleRaw from '@iconify-json/simple-icons/icons.json?raw';

type IconifySet = {
	prefix: string;
	icons: Record<string, { body: string; width?: number; height?: number }>;
	aliases?: Record<string, { parent: string }>;
	width?: number;
	height?: number;
};

type Entry = IconMarkup & { terms: string };

const RAW: string[] = [lucideRaw, simpleRaw];

/**
 * German search terms mapped onto the English icon names. The interface is
 * German, so without this half the searches a user would try come up empty.
 */
const SYNONYMS: Record<string, string[]> = {
	ablage: ['archive', 'folder'],
	akku: ['battery'],
	alarm: ['alarm', 'bell', 'siren'],
	ampel: ['traffic-cone', 'signal'],
	anruf: ['phone'],
	antenne: ['antenna', 'radio'],
	auge: ['eye'],
	auto: ['car'],
	batterie: ['battery'],
	baum: ['tree'],
	benutzer: ['user'],
	bild: ['image'],
	bildschirm: ['monitor'],
	brief: ['mail'],
	buch: ['book'],
	datei: ['file'],
	dateien: ['files', 'file'],
	datenbank: ['database'],
	diagramm: ['chart'],
	drucker: ['printer'],
	einstellungen: ['settings', 'cog'],
	erde: ['globe', 'earth'],
	feuer: ['flame'],
	film: ['film', 'clapperboard'],
	fenster: ['app-window'],
	festplatte: ['hard-drive'],
	geld: ['banknote', 'wallet'],
	glocke: ['bell'],
	haus: ['home', 'house'],
	herz: ['heart'],
	kalender: ['calendar'],
	kamera: ['camera'],
	karte: ['map'],
	kaufen: ['shopping-cart'],
	kompass: ['compass'],
	kopfhörer: ['headphones'],
	lampe: ['lamp', 'lightbulb'],
	licht: ['lightbulb', 'lamp'],
	link: ['link'],
	lupe: ['search'],
	mail: ['mail'],
	maus: ['mouse'],
	mikrofon: ['mic'],
	musik: ['music'],
	nachricht: ['message'],
	netzwerk: ['network', 'router', 'globe'],
	notiz: ['notebook', 'sticky-note'],
	ordner: ['folder'],
	paket: ['package'],
	pflanze: ['sprout', 'leaf'],
	rakete: ['rocket'],
	schild: ['shield'],
	schloss: ['lock'],
	schlüssel: ['key'],
	schrank: ['server'],
	sicherheit: ['shield', 'lock'],
	sonne: ['sun'],
	speicher: ['hard-drive', 'database'],
	stecker: ['plug'],
	stern: ['star'],
	strom: ['zap', 'plug'],
	suche: ['search'],
	tastatur: ['keyboard'],
	telefon: ['phone'],
	temperatur: ['thermometer'],
	terminal: ['terminal'],
	tür: ['door'],
	uhr: ['clock'],
	verschlüsselung: ['lock', 'key'],
	warnung: ['alert', 'triangle-alert'],
	wetter: ['cloud', 'sun'],
	wolke: ['cloud'],
	werkzeug: ['wrench', 'hammer'],
	zahnrad: ['cog', 'settings'],
	zeit: ['clock'],
	zuhause: ['home', 'house']
};

/**
 * Shown before anything is typed. Hand-picked, because "the first 60 icons of
 * the alphabet" is a useless starting point for a homelab dashboard.
 */
const SUGGESTED = [
	'lucide:server',
	'lucide:hard-drive',
	'lucide:database',
	'lucide:network',
	'lucide:router',
	'lucide:globe',
	'lucide:cloud',
	'lucide:shield',
	'lucide:lock',
	'lucide:key',
	'lucide:monitor',
	'lucide:cpu',
	'lucide:container',
	'lucide:box',
	'lucide:terminal',
	'lucide:code',
	'lucide:git-branch',
	'lucide:rocket',
	'lucide:activity',
	'lucide:chart-line',
	'lucide:gauge',
	'lucide:bell',
	'lucide:siren',
	'lucide:eye',
	'lucide:file-text',
	'lucide:folder',
	'lucide:archive',
	'lucide:save',
	'lucide:refresh-cw',
	'lucide:calendar',
	'lucide:clock',
	'lucide:mail',
	'lucide:message-square',
	'lucide:users',
	'lucide:house',
	'lucide:lightbulb',
	'lucide:thermometer',
	'lucide:zap',
	'lucide:sun',
	'lucide:plug',
	'lucide:wrench',
	'lucide:settings',
	'lucide:book-open',
	'lucide:music',
	'lucide:film',
	'lucide:image',
	'lucide:tv',
	'lucide:gamepad-2',
	'lucide:shopping-cart',
	'lucide:wallet',
	'lucide:map',
	'lucide:printer',
	'lucide:camera',
	'lucide:wifi',
	'lucide:star',
	'lucide:bookmark'
];

let byId: Map<string, Entry> | null = null;
let searchable: Entry[] = [];

/**
 * Parsed on first use, not at import: a container that never opens the picker
 * should not pay for it. `?raw` keeps this as one string constant in the
 * bundle instead of thousands of object literals, which is far cheaper to
 * load.
 */
function index(): Map<string, Entry> {
	if (byId) return byId;

	const map = new Map<string, Entry>();
	const list: Entry[] = [];

	for (const raw of RAW) {
		const set = JSON.parse(raw) as IconifySet;
		const defaultWidth = set.width ?? 24;
		const defaultHeight = set.height ?? 24;

		// Aliases point at another icon; collect them per target so they can be
		// searched for without showing up as duplicate results.
		const aliasTerms = new Map<string, string[]>();
		for (const [name, alias] of Object.entries(set.aliases ?? {})) {
			const terms = aliasTerms.get(alias.parent);
			if (terms) terms.push(name);
			else aliasTerms.set(alias.parent, [name]);
		}

		for (const [name, icon] of Object.entries(set.icons)) {
			const id = `${set.prefix}:${name}`;
			const entry: Entry = {
				id,
				body: icon.body,
				viewBox: `0 0 ${icon.width ?? defaultWidth} ${icon.height ?? defaultHeight}`,
				terms: [name, ...(aliasTerms.get(name) ?? [])].join(' ').toLowerCase()
			};
			map.set(id, entry);
			list.push(entry);
		}

		// A stored id may be an alias, so those have to resolve too.
		for (const [name, alias] of Object.entries(set.aliases ?? {})) {
			const parent = map.get(`${set.prefix}:${alias.parent}`);
			if (parent) map.set(`${set.prefix}:${name}`, { ...parent, id: `${set.prefix}:${name}` });
		}
	}

	byId = map;
	searchable = list;
	return map;
}

const strip = ({ id, body, viewBox }: Entry): IconMarkup => ({ id, body, viewBox });

/** Resolves a stored icon value. Returns null for emoji and unknown ids. */
export function getIcon(id: string | null | undefined): IconMarkup | null {
	// `logo:` belongs to the separate logo library; bail out before parsing.
	if (!id || !id.includes(':') || id.startsWith('logo:')) return null;
	const entry = index().get(id);
	return entry ? strip(entry) : null;
}

export type IconSet = 'all' | 'lucide' | 'simple-icons';

/**
 * Ranked search over icon names and aliases. Exact matches first, then names
 * that start with the query, then the rest — otherwise "server" buries
 * `lucide:server` under two dozen `server-*` variants.
 */
export function searchIcons(query: string, set: IconSet = 'all', limit = 120): IconMarkup[] {
	index();

	const pool = set === 'all' ? searchable : searchable.filter((e) => e.id.startsWith(`${set}:`));

	const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
	if (!terms.length) {
		if (set === 'all' || set === 'lucide') {
			const suggested = SUGGESTED.map((id) => byId?.get(id)).filter((e): e is Entry => Boolean(e));
			if (suggested.length) return suggested.map(strip);
		}
		return pool.slice(0, limit).map(strip);
	}

	// Each term may match its own text or a German synonym of it.
	const expanded = terms.map((term) => [term, ...(SYNONYMS[term] ?? [])]);

	const hits: { entry: Entry; score: number }[] = [];
	for (const entry of pool) {
		const name = entry.id.slice(entry.id.indexOf(':') + 1);
		let ok = true;
		for (const candidates of expanded) {
			if (!candidates.some((candidate) => entry.terms.includes(candidate))) {
				ok = false;
				break;
			}
		}
		if (!ok) continue;

		const joined = terms.join('-');
		let score = 3;
		if (name === joined) score = 0;
		else if (name.startsWith(joined)) score = 1;
		else if (expanded.some((c) => c.some((v) => name.startsWith(v)))) score = 2;
		// Concept icons are the usual intent; brand marks win via exact match.
		if (entry.id.startsWith('lucide:')) score -= 0.5;

		hits.push({ entry, score });
	}

	hits.sort((a, b) => a.score - b.score || a.entry.id.localeCompare(b.entry.id));
	return hits.slice(0, limit).map((hit) => strip(hit.entry));
}
