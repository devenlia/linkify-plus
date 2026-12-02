export type Category = {
	id: number;
	name: string;
	/** Iconify id such as `lucide:server`, or a legacy emoji from before. */
	icon: string | null;
	sortIndex: number;
};

/** Everything needed to draw one icon, resolved on the server. */
export type IconMarkup = { id: string; body: string; viewBox: string };

/**
 * A category plus its resolved icon. The icon sets stay on the server, so the
 * markup travels with the page instead of the client looking anything up.
 */
export type CategoryView = Category & { iconSvg: IconMarkup | null };

/** A link plus its resolved icon-library markup, for the same reason. */
export type LinkView = Link & { iconSvg: IconMarkup | null };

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
