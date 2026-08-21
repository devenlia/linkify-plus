export type Category = {
	id: number;
	name: string;
	icon: string | null;
	sortIndex: number;
};

export type Link = {
	id: number;
	categoryId: number | null;
	name: string;
	url: string;
	description: string | null;
	/** Content hash of the cached favicon; resolves to `/icons/<hash>`. */
	iconHash: string | null;
	/** Emoji or image URL set by hand; wins over the fetched favicon. */
	iconOverride: string | null;
	sortIndex: number;
	clickCount: number;
	lastOpenedAt: number | null;
	tags: string[];
};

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
