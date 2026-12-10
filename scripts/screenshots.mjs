/**
 * Regenerates the README screenshots in docs/screenshots/ from a seeded demo
 * dashboard, in light and dark, in the configured language.
 *
 *   pnpm build && pnpm screenshots
 *   LINKIFY_LANG=de pnpm screenshots    # German labels and demo data
 *
 * Starts the production build on its own port with a throwaway database, so
 * nothing here touches ./data.
 */
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { chromium } from '@playwright/test';

const PORT = 4175;
const BASE_URL = `http://127.0.0.1:${PORT}`;
const PASSWORD = 'screenshots';
const LANG = process.env.LINKIFY_LANG === 'de' ? 'de' : 'en';
const OUT = new URL('../docs/screenshots/', import.meta.url).pathname;
const DIR = new URL('../.e2e/screenshots-db/', import.meta.url);

/** Category names per language; everything else is product names. */
const NAMES = {
	en: {
		infra: 'Infrastructure',
		network: 'Network',
		storage: 'Storage',
		media: 'Media',
		downloads: 'Downloads',
		smart: 'Smart Home',
		dev: 'Development',
		monitoring: 'Monitoring',
		docs: 'Documents'
	},
	de: {
		infra: 'Infrastruktur',
		network: 'Netzwerk',
		storage: 'Storage',
		media: 'Medien',
		downloads: 'Downloads',
		smart: 'Smart Home',
		dev: 'Entwicklung',
		monitoring: 'Monitoring',
		docs: 'Dokumente'
	}
}[LANG];

const TAGS = { admin: '#ef4444', extern: '#3b82f6', lan: '#22c55e', media: '#8b5cf6' };

/** [key, icon, parent key, sort mode, links: [name, logo, tags, clicks]] */
const DEMO = [
	['infra', 'lucide:server', null, 'manual', [
		['Proxmox', 'proxmox', ['admin', 'lan'], 40],
		['Portainer', 'portainer', ['admin'], 0],
		['Tailscale', 'tailscale', ['extern'], 0],
		['Vaultwarden', 'vaultwarden', ['lan'], 15]
	]],
	['network', null, 'infra', 'manual', [
		['UniFi', 'unifi', ['admin'], 0],
		['Pi-hole', 'pi-hole', ['lan'], 0],
		['Traefik', 'traefik', ['admin'], 0],
		['WireGuard', 'wireguard', ['lan'], 0],
		['Router', null, ['admin'], 0]
	]],
	['storage', null, 'infra', 'manual', [
		['TrueNAS', 'truenas', ['lan'], 0],
		['Unraid', 'unraid', ['lan'], 0],
		['MinIO', 'minio', ['lan'], 0]
	]],
	['media', 'lucide:clapperboard', null, 'manual', [
		['Jellyfin', 'jellyfin', ['media'], 50],
		['Plex', 'plex', ['media'], 0],
		['Immich', 'immich', ['media'], 20],
		['Audiobookshelf', 'audiobookshelf', ['media'], 0]
	]],
	['downloads', 'lucide:download', 'media', 'name', [
		['Sonarr', 'sonarr', [], 0],
		['Radarr', 'radarr', [], 0],
		['Prowlarr', 'prowlarr', [], 0],
		['qBittorrent', 'qbittorrent', [], 0]
	]],
	['smart', 'lucide:house', null, 'manual', [
		['Home Assistant', 'home-assistant', ['lan'], 60],
		['Frigate', 'frigate', ['lan'], 0],
		['Zigbee2MQTT', 'zigbee2mqtt', ['admin'], 0],
		['Tasmota', 'tasmota', ['lan'], 0],
		['MQTT', 'mqtt', ['admin'], 0]
	]],
	['dev', 'lucide:code', null, 'manual', [
		['GitHub', 'github', ['extern'], 30],
		['Gitea', 'gitea', ['lan'], 0],
		['Vercel', 'vercel', ['extern'], 0],
		['Notion', 'notion', ['extern'], 0],
		['Ollama', 'ollama', ['lan'], 0],
		['Open WebUI', 'open-webui', ['lan'], 0],
		['n8n', 'n8n', ['lan'], 0]
	]],
	['monitoring', 'lucide:activity', null, 'manual', [
		['Grafana', 'grafana', ['admin'], 0],
		['Uptime Kuma', 'uptime-kuma', ['lan'], 0],
		['Telegraf', 'telegraf', ['admin'], 0]
	]],
	['docs', 'lucide:file-text', null, 'manual', [
		['Paperless-ngx', 'paperless-ngx', ['lan'], 0],
		['Nextcloud', 'nextcloud', ['lan'], 0],
		['Mealie', 'mealie', ['lan'], 0],
		['Wikipedia', 'wikipedia', ['extern'], 0]
	]]
];

function seed(file) {
	const db = new DatabaseSync(file);
	const now = Math.floor(Date.now() / 1000);
	const tagIds = {};
	for (const [name, color] of Object.entries(TAGS)) {
		tagIds[name] = db.prepare('INSERT INTO tags (name, color) VALUES (?, ?) RETURNING id').get(name, color).id;
	}
	const categoryIds = {};
	DEMO.forEach(([key, icon, parent, sortMode, links], index) => {
		categoryIds[key] = db
			.prepare(
				'INSERT INTO categories (name, icon, parent_id, sort_mode, sort_index, created_at) VALUES (?, ?, ?, ?, ?, ?) RETURNING id'
			)
			.get(NAMES[key], icon, parent ? categoryIds[parent] : null, sortMode, index, now).id;
		links.forEach(([name, logo, tags, clicks], position) => {
			const { id } = db
				.prepare(
					`INSERT INTO links (category_id, name, url, icon_override, sort_index, click_count, last_opened_at, created_at, updated_at)
					 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`
				)
				.get(
					categoryIds[key],
					name,
					`https://${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.home.lan/`,
					logo ? `logo:${logo}` : null,
					position,
					clicks,
					clicks ? now : null,
					now,
					now
				);
			for (const tag of tags) {
				db.prepare('INSERT INTO link_tags (link_id, tag_id) VALUES (?, ?)').run(id, tagIds[tag]);
			}
		});
	});
	db.close();
}

function setSettings(file, settings) {
	const db = new DatabaseSync(file);
	for (const [key, value] of Object.entries(settings)) {
		db.prepare(
			'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT (key) DO UPDATE SET value = excluded.value'
		).run(`ui.${key}`, String(value));
	}
	db.close();
}

async function waitForServer() {
	for (let i = 0; i < 100; i++) {
		try {
			if ((await fetch(`${BASE_URL}/health`)).ok) return;
		} catch {
			// Not up yet.
		}
		await new Promise((resolve) => setTimeout(resolve, 100));
	}
	throw new Error('The server did not start.');
}

rmSync(DIR, { recursive: true, force: true });
mkdirSync(DIR, { recursive: true });
mkdirSync(OUT, { recursive: true });
const dbFile = new URL('linkify.db', DIR).pathname;

const server = spawn(process.execPath, ['build/index.js'], {
	env: {
		...process.env,
		PORT: String(PORT),
		HOST: '127.0.0.1',
		ORIGIN: BASE_URL,
		LINKIFY_DB: dbFile,
		LINKIFY_PASSWORD: PASSWORD,
		LINKIFY_LANG: LANG
	},
	stdio: ['ignore', 'inherit', 'inherit']
});

const browser = await chromium.launch();
try {
	await waitForServer();
	seed(dbFile);

	// Log in once and hand the session to every context below.
	const login = await browser.newContext();
	const loginPage = await login.newPage();
	await loginPage.goto(`${BASE_URL}/login`);
	await loginPage.locator('#password').fill(PASSWORD);
	await loginPage.locator('button[type=submit]').click();
	await loginPage.waitForURL(`${BASE_URL}/`);
	const storageState = await login.storageState();
	await login.close();

	for (const theme of ['light', 'dark']) {
		/** A logged-in page in this theme at the given size and scale. */
		const open = async (width, height, deviceScaleFactor, settings) => {
			setSettings(dbFile, settings);
			const context = await browser.newContext({
				storageState,
				viewport: { width, height },
				deviceScaleFactor,
				locale: LANG === 'de' ? 'de-DE' : 'en-US'
			});
			await context.addInitScript((value) => localStorage.setItem('linkify-theme', value), theme);
			const page = await context.newPage();
			await page.goto(`${BASE_URL}/`);
			await page.waitForLoadState('networkidle');
			// Plates are decided in the browser once the images have loaded.
			await page.waitForTimeout(400);
			return page;
		};
		const defaults = { layout: 'compact', frequentRows: 1, iconPlates: 'auto' };

		for (const [layout, height] of [['compact', 900], ['comfortable', 900], ['columns', 720]]) {
			const page = await open(1280, height, 1.25, { ...defaults, layout });
			await page.screenshot({ path: `${OUT}${layout}-${theme}.png` });
			await page.context().close();
		}

		/** Dialogs at twice the scale, cropped with a margin of backdrop around them. */
		const dialogShot = async (name, openDialog) => {
			const page = await open(1280, 900, 2, defaults);
			await openDialog(page);
			const dialog = page.locator('dialog[open]');
			await dialog.waitFor();
			await page.waitForTimeout(200);
			const box = await dialog.boundingBox();
			const margin = 32;
			await page.screenshot({
				path: `${OUT}${name}-${theme}.png`,
				clip: {
					x: box.x - margin,
					y: box.y - margin,
					width: box.width + margin * 2,
					height: box.height + margin * 2
				}
			});
			await page.context().close();
		};

		await dialogShot('settings', (page) =>
			page.locator('header button[aria-haspopup=menu]').locator('xpath=../following-sibling::button[2]').click()
		);
		await dialogShot('category-dialog', async (page) => {
			const heading = page.locator(`h3:text-is("${NAMES.downloads}")`);
			await heading.hover();
			await heading.locator('..').locator('button').first().click();
		});

		// Icon contrast: the same row with and without plates, dark theme only.
		if (theme === 'dark') {
			for (const [name, plates] of [['contrast-off', 'off'], ['contrast-auto', 'auto']]) {
				const page = await open(1280, 900, 1.25, { layout: 'comfortable', frequentRows: 0, iconPlates: plates });
				const section = page.locator(`main section:has(> div > h2:text-is("${NAMES.smart}"))`);
				await section.scrollIntoViewIfNeeded();
				await page.mouse.move(0, 0);
				await section.screenshot({ path: `${OUT}${name}.png` });
				await page.context().close();
			}
		}
	}
	console.log(`Screenshots written to ${OUT}`);
} finally {
	await browser.close();
	server.kill();
}
