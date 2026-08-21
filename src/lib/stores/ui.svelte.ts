import { browser } from '$app/environment';
import type { Link } from '$lib/types';

const THEME_KEY = 'linkify-theme';

class UiState {
	/** Reveals add/edit/delete affordances and enables dragging. */
	editMode = $state(false);
	query = $state('');
	activeTags = $state<string[]>([]);
	dark = $state(false);
	/** First search result, so Enter in the search box can open it. */
	topHit = $state<Link | null>(null);

	constructor() {
		if (browser) {
			this.dark = document.documentElement.classList.contains('dark');
		}
	}

	toggleTheme(): void {
		this.dark = !this.dark;
		document.documentElement.classList.toggle('dark', this.dark);
		try {
			localStorage.setItem(THEME_KEY, this.dark ? 'dark' : 'light');
		} catch {
			// Private mode or blocked storage — the toggle still works for this visit.
		}
	}

	toggleTag(tag: string): void {
		this.activeTags = this.activeTags.includes(tag)
			? this.activeTags.filter((entry) => entry !== tag)
			: [...this.activeTags, tag];
	}

	reset(): void {
		this.query = '';
		this.activeTags = [];
	}

	get filtering(): boolean {
		return this.query.trim().length > 0 || this.activeTags.length > 0;
	}
}

export const ui = new UiState();

/** Best-effort click counting; must never delay opening a link. */
export function countClick(id: number): void {
	try {
		navigator.sendBeacon('/api/click', String(id));
	} catch {
		// Beacons are unavailable in some contexts — the link still opens.
	}
}

/** Case-insensitive match across name, URL, description and tags. */
export function matchesFilter(link: Link, query: string, tags: string[]): boolean {
	if (tags.length && !tags.every((tag) => link.tags.some((entry) => entry === tag))) return false;

	const needle = query.trim().toLowerCase();
	if (!needle) return true;

	const haystack = [link.name, link.url, link.description ?? '', link.tags.join(' ')]
		.join(' ')
		.toLowerCase();
	return needle.split(/\s+/).every((part) => haystack.includes(part));
}
