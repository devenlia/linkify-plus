export type Category = {
	id: number;
	name: string;
	/** Iconify id such as `lucide:server`, or a legacy emoji from before. */
	icon: string | null;
	sortIndex: number;
	/** Set for a subcategory. Only one level deep: a parent never has a parent. */
	parentId: number | null;
	/** How the links inside are ordered. */
	sortMode: SortMode;
};

export const SORT_MODES = ['manual', 'name', 'clicks'] as const;
export type SortMode = (typeof SORT_MODES)[number];

export const SORT_MODE_LABELS: Record<SortMode, string> = {
	manual: 'Manuell',
	name: 'Name (A–Z)',
	clicks: 'Meistgenutzt'
};

export const isSortMode = (value: unknown): value is SortMode =>
	SORT_MODES.includes(value as SortMode);

const byName = (a: Link, b: Link) => a.name.localeCompare(b.name, 'de', { sensitivity: 'base' });

/** Display order of one category's links. `manual` keeps the stored order. */
export function sortLinks<T extends Link>(links: T[], mode: SortMode): T[] {
	if (mode === 'name') return links.toSorted(byName);
	if (mode === 'clicks') return links.toSorted((a, b) => b.clickCount - a.clickCount || byName(a, b));
	return links;
}

/** Everything needed to draw one icon, resolved on the server. */
export type IconMarkup = { id: string; body: string; viewBox: string };

/**
 * A category plus its resolved icon. The icon sets stay on the server, so the
 * markup travels with the page instead of the client looking anything up.
 */
export type CategoryView = Category & { iconSvg: IconMarkup | null };

/**
 * Logo files for each theme, for logos that ship a light and a dark variant.
 * Resolved on the server from the logo index.
 */
export type ThemedLogo = { light: string; dark: string };

/** A link plus its resolved icon-library markup, for the same reason. */
export type LinkView = Link & { iconSvg: IconMarkup | null; themedLogo?: ThemedLogo | null };

/** Dashboard presentation, stored per instance in the `settings` table. */
export type Layout = 'comfortable' | 'compact' | 'columns';
export type UiSettings = {
	layout: Layout;
	/** Rows of "Häufig benutzt"; 0 hides the section. */
	frequentRows: 0 | 1 | 2;
	/** `auto` puts a contrasting plate behind image icons that would vanish. */
	iconPlates: 'auto' | 'off';
};

export const DEFAULT_UI_SETTINGS: UiSettings = {
	layout: 'compact',
	frequentRows: 1,
	iconPlates: 'auto'
};

export const LAYOUT_LABELS: Record<Layout, string> = {
	comfortable: 'Kacheln',
	compact: 'Kompakt',
	columns: 'Spalten'
};

/** Fills gaps and drops anything invalid, so a bad stored value never breaks the page. */
export function parseUiSettings(raw: Partial<Record<keyof UiSettings, unknown>>): UiSettings {
	const layout = raw.layout;
	const rows = Number(raw.frequentRows);
	const plates = raw.iconPlates;
	return {
		layout:
			layout === 'comfortable' || layout === 'compact' || layout === 'columns'
				? layout
				: DEFAULT_UI_SETTINGS.layout,
		frequentRows:
			raw.frequentRows !== undefined && raw.frequentRows !== '' && (rows === 0 || rows === 1 || rows === 2)
				? (rows as UiSettings['frequentRows'])
				: DEFAULT_UI_SETTINGS.frequentRows,
		iconPlates: plates === 'auto' || plates === 'off' ? plates : DEFAULT_UI_SETTINGS.iconPlates
	};
}

/** How a link gets its icon. Derived from `iconOverride`, never stored. */
export type IconMode = 'auto' | 'icon' | 'logo';

export const LOGO_PREFIX = 'logo:';
const ICONIFY_ID = /^[a-z0-9-]+:[a-z0-9-]+$/;

/** True for an icon-library reference such as `lucide:server`. */
export const isIconifyId = (value: string | null | undefined): boolean =>
	Boolean(value && !value.startsWith(LOGO_PREFIX) && ICONIFY_ID.test(value.trim()));

export function iconModeOf(iconOverride: string | null | undefined): IconMode {
	const value = iconOverride?.trim();
	if (!value) return 'auto';
	if (value.startsWith(LOGO_PREFIX)) return 'logo';
	if (isIconifyId(value)) return 'icon';
	// A pasted image URL or a legacy emoji — both live under the logo mode's
	// free field.
	return 'logo';
}

export const isImageUrl = (value: string): boolean => /^(https?:)?\/\//i.test(value.trim());

export type Link = {
	id: number;
	categoryId: number | null;
	name: string;
	url: string;
	description: string | null;
	/** Content hash of the cached favicon; resolves to `/icons/<hash>`. */
	iconHash: string | null;
	/**
	 * Set by hand and wins over the fetched favicon: an icon-library id, a
	 * `logo:<name>` reference, an image URL or a legacy emoji.
	 */
	iconOverride: string | null;
	sortIndex: number;
	clickCount: number;
	lastOpenedAt: number | null;
	tags: string[];
};

export type Tag = {
	id: number;
	name: string;
	/** Hex colour. Assigned at random on creation, editable in the tag manager. */
	color: string;
};

/**
 * New tags are drawn from this palette at random. Mid-tones on purpose: the
 * chip styling tints them towards black or white depending on the theme, so a
 * colour has to stay readable in both directions.
 */
export const TAG_COLORS = [
	'#ef4444',
	'#f97316',
	'#f59e0b',
	'#eab308',
	'#84cc16',
	'#22c55e',
	'#10b981',
	'#14b8a6',
	'#06b6d4',
	'#0ea5e9',
	'#3b82f6',
	'#6366f1',
	'#8b5cf6',
	'#a855f7',
	'#d946ef',
	'#ec4899',
	'#f43f5e'
] as const;

export const randomTagColor = (): string =>
	TAG_COLORS[Math.floor(Math.random() * TAG_COLORS.length)];

/**
 * Falls back to a fixed palette entry so a NULL colour never breaks styling.
 * Deliberately not random: the fallback has to look the same on every render.
 */
export const tagColor = (color: string | null | undefined): string => color || TAG_COLORS[8];

export const UNCATEGORIZED = 0;

/** Why a favicon lookup failed. Shared so the UI can explain it. */
export type FailureCode =
	| 'cert'
	| 'dns'
	| 'refused'
	| 'timeout'
	| 'tls'
	| 'http'
	| 'no-icon'
	| 'network';

const MESSAGES: Record<FailureCode, string> = {
	cert: 'Zertifikat nicht vertrauenswürdig (selbstsigniert oder abgelaufen). Für interne Dienste LINKIFY_INSECURE_TLS=1 setzen und neu starten.',
	tls: 'TLS-Verbindung fehlgeschlagen. Läuft der Dienst wirklich über https?',
	dns: 'Hostname nicht auflösbar. Aus dem Container heraus erreichbar?',
	refused: 'Verbindung abgelehnt. Falscher Port, oder der Dienst läuft nicht?',
	timeout: 'Zeitüberschreitung nach 5 Sekunden.',
	http: 'Die Seite hat mit einem Fehler geantwortet (z. B. Login erforderlich).',
	'no-icon': 'Die Seite ist erreichbar, hat aber kein nutzbares Favicon.',
	network: 'Die Seite war nicht erreichbar.'
};

export const faviconErrorMessage = (code: FailureCode | null | undefined): string | null =>
	code ? (MESSAGES[code] ?? MESSAGES.network) : null;
