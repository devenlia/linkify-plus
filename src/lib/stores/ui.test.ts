import { describe, expect, it } from 'vitest';
import type { Link } from '#lib/types.ts';
import { matchesFilter, ui } from './ui.svelte';

const link: Link = {
	id: 1,
	categoryId: null,
	name: 'Grafana',
	url: 'https://grafana.home.lan/',
	description: 'Dashboards für alles',
	iconHash: null,
	iconOverride: null,
	sortIndex: 0,
	clickCount: 0,
	lastOpenedAt: null,
	tags: ['Monitoring', 'ops']
};

describe('matchesFilter', () => {
	it('matches everything without a filter', () => {
		expect(matchesFilter(link, '', [])).toBe(true);
		expect(matchesFilter(link, '   ', [])).toBe(true);
	});

	it('searches name, URL, description and tags, ignoring case', () => {
		expect(matchesFilter(link, 'GRAF', [])).toBe(true);
		expect(matchesFilter(link, 'home.lan', [])).toBe(true);
		expect(matchesFilter(link, 'dashboards', [])).toBe(true);
		expect(matchesFilter(link, 'monitoring', [])).toBe(true);
		expect(matchesFilter(link, 'jellyfin', [])).toBe(false);
	});

	it('needs every word to match somewhere', () => {
		expect(matchesFilter(link, 'grafana ops', [])).toBe(true);
		expect(matchesFilter(link, 'grafana media', [])).toBe(false);
	});

	it('needs every selected tag', () => {
		expect(matchesFilter(link, '', ['ops'])).toBe(true);
		expect(matchesFilter(link, '', ['ops', 'Monitoring'])).toBe(true);
		expect(matchesFilter(link, '', ['ops', 'media'])).toBe(false);
	});
});

describe('ui store', () => {
	it('toggles tags and resets the filter', () => {
		ui.toggleTag('ops');
		ui.query = 'x';
		expect(ui.filtering).toBe(true);
		ui.toggleTag('ops');
		expect(ui.activeTags).toEqual([]);
		ui.reset();
		expect(ui.filtering).toBe(false);
	});

	it('opens dialogs with their context', () => {
		ui.openLinkDialog(null, 7);
		expect(ui.linkDialog).toEqual({ open: true, link: null, categoryId: 7 });
		ui.openCategoryDialog();
		expect(ui.categoryDialog).toEqual({ open: true, category: null, parentId: null });
		ui.openCategoryDialog(null, 7);
		expect(ui.categoryDialog).toEqual({ open: true, category: null, parentId: 7 });
	});
});

describe('search selection', () => {
	it('starts at the first hit and stops at either end', () => {
		ui.hits = [1, 2, 3].map((id) => ({ ...link, id }) as never);
		ui.hitIndex = 0;
		expect(ui.topHit?.id).toBe(1);
		ui.moveHit(-1);
		expect(ui.topHit?.id).toBe(1);
		ui.moveHit(1);
		ui.moveHit(1);
		ui.moveHit(1);
		expect(ui.topHit?.id).toBe(3);
		ui.hits = [];
		expect(ui.topHit).toBeNull();
		ui.moveHit(1);
		expect(ui.hitIndex).toBe(2);
	});
});
