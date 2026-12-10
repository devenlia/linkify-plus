import type { Messages } from './en.ts';

/** German UI strings. The type keeps every key in step with `en.ts`. */
export const de: Messages = {
	common: {
		save: 'Speichern',
		cancel: 'Abbrechen',
		close: 'Schließen',
		delete: 'Löschen',
		confirmDelete: 'Wirklich löschen?',
		remove: 'Entfernen',
		searching: 'Suche …',
		saveFailed: 'Speichern fehlgeschlagen.',
		nameRequired: 'Bitte einen Namen angeben.',
		noOrder: 'Keine Reihenfolge übermittelt.',
		saving: 'Speichert …',
		unreachable: 'Server nicht erreichbar. Es wurde nichts gespeichert.',
		sessionExpired: 'Die Sitzung ist abgelaufen. Bitte neu anmelden.',
		dismiss: 'Schließen'
	},
	toast: {
		linkCreated: (name) => `${name} hinzugefügt`,
		linkSaved: (name) => `${name} gespeichert`,
		linkDeleted: 'Link gelöscht',
		categorySaved: 'Kategorie gespeichert',
		categoryDeleted: 'Kategorie gelöscht',
		settingsSaved: 'Einstellungen gespeichert',
		orderFailed: 'Die neue Reihenfolge konnte nicht gespeichert werden.'
	},
	header: {
		search: 'Suchen …',
		searchLabel: 'Links durchsuchen',
		searchHit: (name) => `Enter öffnet ${name}. Mit den Pfeiltasten ein anderes Ergebnis wählen.`,
		edit: 'Bearbeiten',
		editTitle: 'Links und Kategorien anlegen, bearbeiten und anordnen',
		done: 'Fertig',
		editing: 'Bearbeiten',
		editHint: 'Link anklicken zum Bearbeiten, ziehen zum Verschieben.',
		manageTags: 'Tags verwalten',
		settings: 'Einstellungen',
		toggleTheme: 'Design umschalten',
		logout: 'Abmelden'
	},
	dashboard: {
		uncategorized: 'Ohne Kategorie',
		frequent: 'Häufig benutzt',
		editCategory: (name) => `Kategorie ${name} bearbeiten`,
		addLinkTo: (name) => `Link in ${name} anlegen`,
		addSubcategoryTo: (name) => `Unterkategorie in ${name} anlegen`,
		categoryUp: 'Kategorie nach oben',
		categoryDown: 'Kategorie nach unten',
		linkEarlier: (name) => `${name} nach vorne`,
		linkLater: (name) => `${name} nach hinten`,
		emptyGroup: 'Noch nichts hier.',
		addLink: 'Link',
		addCategory: 'Kategorie',
		sortedBy: (mode) => `Sortiert: ${mode}`,
		noLinks: 'Noch keine Links.',
		firstLink: 'Ersten Link anlegen',
		noMatches: (query) => `Keine Treffer für „${query}“.`,
		noTagMatches: 'Kein Link hat alle gewählten Tags.',
		resetFilter: 'Filter zurücksetzen'
	},
	tile: {
		tags: (tags) => `Tags: ${tags}`,
		edit: (name) => `${name} bearbeiten`
	},
	linkDialog: {
		titleNew: 'Neuer Link',
		titleEdit: 'Link bearbeiten',
		url: 'URL',
		urlPlaceholder: 'grafana.home.lan',
		name: 'Name',
		namePlaceholder: 'wird aus der Seite übernommen',
		icon: 'Icon',
		modes: {
			auto: { label: 'Automatisch', hint: 'Favicon wird von der Seite geladen.' },
			icon: { label: 'Symbol', hint: 'Ein Symbol aus der mitgelieferten Bibliothek.' },
			logo: { label: 'Logo', hint: 'Das Logo des Dienstes, oder eine eigene Bild-URL.' }
		},
		noIcon: 'kein Icon',
		noSymbol: 'kein Symbol',
		noLogo: 'kein Logo',
		lookingUp: 'Titel und Icon werden geladen…',
		reloading: 'Lädt …',
		reloadIcon: 'Icon neu laden',
		reloadFailed: 'Icon konnte nicht geladen werden.',
		pickSymbol: 'Symbol wählen',
		otherSymbol: 'Anderes Symbol',
		pickLogo: 'Logo wählen',
		otherLogo: 'Anderes Logo',
		customUrl: 'Oder eigene Bild-URL',
		customUrlPlaceholder: 'https://beispiel.lan/logo.png',
		category: 'Kategorie',
		tags: 'Tags',
		noTags: 'Noch keine Tags. Anlegen über',
		noTagsPath: '+ → Tags verwalten',
		more: 'Mehr',
		description: 'Beschreibung'
	},
	categoryDialog: {
		titleNew: 'Neue Kategorie',
		titleEdit: 'Kategorie bearbeiten',
		icon: 'Icon',
		pickIcon: 'Icon auswählen',
		name: 'Name',
		parent: 'Unterkategorie von',
		noParent: 'Keiner (oberste Ebene)',
		hasChildren: 'Hat selbst Unterkategorien und bleibt deshalb oben.',
		sort: 'Links sortieren',
		deleteHint:
			'Die Links bleiben erhalten und rutschen nach „Ohne Kategorie“, Unterkategorien rücken nach oben.'
	},
	sortModes: {
		manual: 'Manuell',
		name: 'Name (A–Z)',
		clicks: 'Meistgenutzt'
	},
	iconPicker: {
		title: 'Icon auswählen',
		search: 'Icon suchen … (z. B. server, proxmox, haus)',
		searchLabel: 'Icon suchen',
		sets: { all: 'Alle', lucide: 'Symbole', 'simple-icons': 'Marken' },
		none: 'Kein Icon',
		noResults: (query) => `Kein Icon für „${query}“.`,
		credits: 'Lucide (ISC) und Simple Icons (CC0) — mitgeliefert, keine externen Aufrufe.'
	},
	logoPicker: {
		title: 'Logo auswählen',
		search: 'Dienst suchen … (z. B. jellyfin, proxmox, nextcloud)',
		searchLabel: 'Logo suchen',
		noResults: (query) => `Kein Logo für „${query}“.`,
		credits: 'dashboard-icons (Apache-2.0) — mitgeliefert, keine externen Aufrufe.'
	},
	settings: {
		title: 'Einstellungen',
		layout: 'Anordnung',
		layouts: { comfortable: 'Kacheln', compact: 'Kompakt', columns: 'Spalten' },
		frequent: 'Häufig benutzt',
		rows: { 0: 'Aus', 1: '1 Zeile', 2: '2 Zeilen' },
		plates: 'Icon-Hintergrund',
		platesHint: 'Platte hinter Icons, die sonst im Hintergrund verschwinden',
		plateOptions: { auto: 'Automatisch', off: 'Nie' }
	},
	tagDialog: {
		title: 'Tags verwalten',
		hint: 'Neue Tags bekommen automatisch eine zufällige Farbe.',
		changeColor: (name) => `Farbe von ${name} ändern`,
		nameOf: (name) => `Name von ${name}`,
		confirm: 'Wirklich?',
		deleteTag: (name) => `${name} löschen`,
		color: (color) => `Farbe ${color}`,
		empty: 'Noch keine Tags. Leg unten den ersten an.',
		reroll: 'Andere Farbe würfeln',
		newTag: 'Neuer Tag',
		create: 'Anlegen',
		createFailed: 'Anlegen fehlgeschlagen.'
	},
	login: {
		title: 'Anmelden',
		prompt: 'Bitte Passwort eingeben, um fortzufahren.',
		password: 'Passwort',
		submit: 'Anmelden',
		submitting: 'Anmelden…',
		throttled: 'Zu viele Versuche. Bitte kurz warten.',
		wrong: 'Falsches Passwort.'
	},
	error: {
		fallback: 'Etwas ist schiefgelaufen.',
		back: 'Zurück zum Dashboard'
	},
	errors: {
		invalidUrl: 'Bitte eine gültige URL angeben.',
		categoryGone: 'Die Kategorie gibt es nicht mehr. Bitte die Seite neu laden.',
		linkGone: 'Den Link gibt es nicht mehr. Bitte die Seite neu laden.',
		tagGone: 'Den Tag gibt es nicht mehr. Bitte die Seite neu laden.',
		unknownLink: 'Unbekannter Link.',
		unknownCategory: 'Unbekannte Kategorie.',
		unknownTag: 'Unbekannter Tag.',
		nestedTooDeep: 'Unterkategorien können keine weiteren Unterkategorien haben.',
		parentHasChildren: 'Diese Kategorie hat selbst Unterkategorien und bleibt deshalb oben.',
		tagExists: (name) => `Den Tag „${name}“ gibt es schon.`
	},
	favicon: {
		cert: 'Zertifikat nicht vertrauenswürdig (selbstsigniert oder abgelaufen). Für interne Dienste LINKIFY_INSECURE_TLS=1 setzen und neu starten.',
		tls: 'TLS-Verbindung fehlgeschlagen. Läuft der Dienst wirklich über https?',
		dns: 'Hostname nicht auflösbar. Aus dem Container heraus erreichbar?',
		refused: 'Verbindung abgelehnt. Falscher Port, oder der Dienst läuft nicht?',
		timeout: 'Zeitüberschreitung nach 5 Sekunden.',
		http: 'Die Seite hat mit einem Fehler geantwortet (z. B. Login erforderlich).',
		'no-icon': 'Die Seite ist erreichbar, hat aber kein nutzbares Favicon.',
		network: 'Die Seite war nicht erreichbar.'
	}
};
