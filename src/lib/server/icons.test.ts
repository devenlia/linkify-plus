import { describe, expect, it } from 'vitest';
import { getIcon, searchIcons } from './icons';
import { existsSync } from 'node:fs';
import { hasLogo, logoName, searchLogos, themedLogo } from './logos';

describe('getIcon', () => {
	it('resolves an icon id to its markup', () => {
		const icon = getIcon('lucide:server');
		expect(icon?.id).toBe('lucide:server');
		expect(icon?.viewBox).toBe('0 0 24 24');
		expect(icon?.body).toContain('<');
	});

	it('resolves aliases, since a stored id may be one', () => {
		// `home` is an alias of `house` in Lucide.
		expect(getIcon('lucide:home')?.body).toBe(getIcon('lucide:house')?.body);
	});

	it.each([null, undefined, '', '🚀', 'logo:jellyfin', 'lucide:does-not-exist', 'nope:server'])(
		'returns null for %j',
		(value) => {
			expect(getIcon(value)).toBeNull();
		}
	);
});

describe('searchIcons', () => {
	it('puts the exact match first', () => {
		expect(searchIcons('server')[0].id).toBe('lucide:server');
	});

	it('understands German search terms', () => {
		expect(searchIcons('haus').map((icon) => icon.id)).toContain('lucide:house');
		expect(searchIcons('festplatte').map((icon) => icon.id)).toContain('lucide:hard-drive');
	});

	it('requires every term to match', () => {
		const ids = searchIcons('hard drive').map((icon) => icon.id);
		expect(ids).toContain('lucide:hard-drive');
		expect(ids.every((id) => id.includes('hard') || id.includes('drive') || id.includes('disk'))).toBe(
			true
		);
	});

	it('filters by icon set', () => {
		expect(searchIcons('proxmox', 'simple-icons').map((icon) => icon.id)).toContain(
			'simple-icons:proxmox'
		);
		expect(searchIcons('server', 'simple-icons').every((icon) => icon.id.startsWith('simple-icons:'))).toBe(
			true
		);
	});

	it('suggests homelab icons before anything is typed', () => {
		const ids = searchIcons('').map((icon) => icon.id);
		expect(ids[0]).toBe('lucide:server');
		expect(searchIcons('  ', 'simple-icons').length).toBeGreaterThan(0);
	});

	it('caps the result size', () => {
		expect(searchIcons('a')).toHaveLength(120);
		expect(searchIcons('a', 'all', 5)).toHaveLength(5);
	});
});

describe('logos', () => {
	it('validates names against the bundled index', () => {
		expect(hasLogo('jellyfin')).toBe(true);
		expect(hasLogo('definitely-not-a-logo')).toBe(false);
		// The name ends up in a file path, so traversal must never pass.
		expect(hasLogo('../package')).toBe(false);
		expect(hasLogo('')).toBe(false);
	});

	it('reads stored logo references', () => {
		expect(logoName('logo:jellyfin')).toBe('jellyfin');
		expect(logoName('logo:../../etc/passwd')).toBeNull();
		expect(logoName('lucide:server')).toBeNull();
		expect(logoName(null)).toBeNull();
	});

	it('ranks the exact name first', () => {
		expect(searchLogos('jellyfin')[0]).toBe('jellyfin');
		expect(searchLogos('home assistant')[0]).toBe('home-assistant');
	});

	it('pick the light variant of a dark logo for the dark theme', () => {
		// Upstream labels `portainer-dark` as the dark variant, but it is the
		// light artwork: the sync script measures instead of trusting labels.
		expect(themedLogo('github')).toEqual({ light: 'github', dark: 'github-light' });
		expect(themedLogo('portainer')).toEqual({ light: 'portainer', dark: 'portainer-dark' });
		expect(themedLogo('jellyfin')).toBeNull();
		expect(themedLogo(null)).toBeNull();
	});

	it('ship every themed variant as a file', () => {
		for (const name of ['github', 'portainer', 'tailscale', 'apple']) {
			const themed = themedLogo(name)!;
			expect(existsSync(`static/logos/${themed.light}.svg`)).toBe(true);
			expect(existsSync(`static/logos/${themed.dark}.svg`)).toBe(true);
		}
	});

	it('suggests common services before anything is typed', () => {
		const suggested = searchLogos('');
		expect(suggested).toContain('proxmox');
		expect(suggested.every((name) => hasLogo(name))).toBe(true);
	});
});
