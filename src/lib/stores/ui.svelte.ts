import { browser } from '$app/env';
import type { CategoryView, Link, LinkView } from '#lib/types.ts';

const THEME_KEY = 'linkify-theme';

class UiState {
	/**
	 * The one mode for changing the dashboard: adding, editing and arranging.
	 * Outside it the page is a launcher with nothing to click but links.
	 */
	editMode = $state(false);
	query = $state('');
	activeTags = $state<string[]>([]);
	dark = $state(false);
	/**
	 * Search results in the order they are shown, and the one Enter in the
	 * search box opens. The arrow keys move the selection.
	 */
	hits = $state.raw<LinkView[]>([]);
	hitIndex = $state(0);

	// Dialog state lives in the store because the add menu sits in the header
	// (layout) while the dialogs are rendered by the dashboard (page).
	linkDialog = $state<{ open: boolean; link: LinkView | null; categoryId: number | null }>({
		open: false,
		link: null,
		categoryId: null
	});
	categoryDialog = $state<{ open: boolean; category: CategoryView | null; parentId: number | null }>({
		open: false,
		category: null,
		parentId: null
	});
	tagDialogOpen = $state(false);
	settingsDialogOpen = $state(false);
	transferDialogOpen = $state(false);

	constructor() {
		if (browser) {
			this.dark = document.documentElement.classList.contains('dark');
		}
	}

	openLinkDialog(link: LinkView | null = null, categoryId: number | null = null): void {
		this.linkDialog = { open: true, link, categoryId };
	}

	/** `parentId` preselects the parent when creating a subcategory. */
	openCategoryDialog(category: CategoryView | null = null, parentId: number | null = null): void {
		this.categoryDialog = { open: true, category, parentId };
	}

	openTagDialog(): void {
		this.tagDialogOpen = true;
	}

	openSettingsDialog(): void {
		this.settingsDialogOpen = true;
	}

	openTransferDialog(): void {
		this.transferDialogOpen = true;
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

	get topHit(): LinkView | null {
		return this.hits[this.hitIndex] ?? null;
	}

	/** Moves the selection, stopping at either end. */
	moveHit(delta: number): void {
		if (!this.hits.length) return;
		this.hitIndex = Math.min(this.hits.length - 1, Math.max(0, this.hitIndex + delta));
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
