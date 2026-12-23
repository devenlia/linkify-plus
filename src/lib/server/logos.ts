/**
 * Search index for the vendored logo library.
 *
 * The artwork itself lives in `static/logos/` and is served straight off disk
 * — see `scripts/sync-logos.mjs` for why. Only this small index is loaded into
 * the process, so the whole library costs well under a megabyte of memory.
 *
 * The point of the library is that it needs no outbound traffic at all: on a
 * segmented network the favicon fetch is exactly the thing that fails, so a
 * logo picker reaching for a CDN would fail in the same situations.
 */
import { LOGO_PREFIX, type ThemedLogo } from '#lib/types.ts';
import raw from './logo-index.json?raw';

type Index = {
	commit: string;
	count: number;
	terms: Record<string, string>;
	/** name -> [file for the light theme, file for the dark theme] */
	themed?: Record<string, [string, string]>;
};

const NAME = /^[a-z0-9][a-z0-9._-]*$/;

let index: Index | null = null;
let entries: { name: string; terms: string }[] = [];

function load(): Index {
	if (index) return index;
	index = JSON.parse(raw) as Index;
	entries = Object.entries(index.terms).map(([name, terms]) => ({ name, terms }));
	return index;
}

/** Services people actually run at home, shown before anything is typed. */
const SUGGESTED = [
	'proxmox', 'portainer', 'docker', 'home-assistant', 'jellyfin', 'plex', 'emby',
	'sonarr', 'radarr', 'prowlarr', 'bazarr', 'qbittorrent', 'transmission', 'sabnzbd',
	'nextcloud', 'immich', 'paperless-ngx', 'vaultwarden', 'gitea', 'forgejo', 'gitlab',
	'grafana', 'prometheus', 'influxdb', 'uptime-kuma', 'netdata', 'pi-hole', 'adguard-home',
	'traefik', 'nginx-proxy-manager', 'caddy', 'wireguard', 'tailscale', 'opnsense', 'pfsense',
	'unifi', 'truenas', 'unraid', 'openmediavault', 'frigate', 'zigbee2mqtt', 'node-red',
	'esphome', 'authentik', 'authelia', 'keycloak', 'mealie', 'audiobookshelf', 'navidrome',
	'calibre-web', 'kavita', 'homarr', 'heimdall', 'watchtower', 'duplicati', 'minio',
	'syncthing', 'jenkins', 'n8n', 'ollama'
];

/** True when the library actually contains this logo. */
export function hasLogo(name: string): boolean {
	if (!NAME.test(name)) return false;
	return name in load().terms;
}

/**
 * Validates a stored `logo:<name>` value. Returns the bare name, or null if
 * the value is not a logo reference or names something we do not ship.
 */
export function logoName(value: string | null | undefined): string | null {
	if (!value?.startsWith(LOGO_PREFIX)) return null;
	const name = value.slice(LOGO_PREFIX.length);
	return hasLogo(name) ? name : null;
}

/**
 * The files to draw per theme for a logo that ships a light and a dark
 * variant, or null when one file serves both.
 */
export function themedLogo(name: string | null): ThemedLogo | null {
	if (!name) return null;
	const pair = load().themed?.[name];
	return pair ? { light: pair[0], dark: pair[1] } : null;
}

/**
 * Ranked name search. Exact first, then prefix, then anywhere in the name,
 * aliases and categories that dashboard-icons ships.
 */
export function searchLogos(query: string, limit = 96): string[] {
	const data = load();

	const terms = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
	if (!terms.length) {
		return SUGGESTED.filter((name) => name in data.terms).slice(0, limit);
	}

	const joined = terms.join('-');
	const hits: { name: string; score: number }[] = [];

	for (const entry of entries) {
		if (!terms.every((term) => entry.terms.includes(term))) continue;

		let score = 3;
		if (entry.name === joined) score = 0;
		else if (entry.name.startsWith(joined)) score = 1;
		else if (terms.some((term) => entry.name.startsWith(term))) score = 2;

		hits.push({ name: entry.name, score });
	}

	hits.sort((a, b) => a.score - b.score || a.name.localeCompare(b.name));
	return hits.slice(0, limit).map((hit) => hit.name);
}

/** Drops a `logo:` reference to a logo this build does not ship. */
export const knownIconOverride = (value: string | null): string | null =>
	value?.startsWith(LOGO_PREFIX) && !logoName(value) ? null : value;
