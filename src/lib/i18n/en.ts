/**
 * English UI strings, and the shape every other language has to match.
 * Entries that take a value are functions, so a translation can put the value
 * wherever its grammar wants it.
 */
export const en = {
	common: {
		save: 'Save',
		cancel: 'Cancel',
		close: 'Close',
		delete: 'Delete',
		confirmDelete: 'Really delete?',
		remove: 'Remove',
		searching: 'Searching …',
		saveFailed: 'Saving failed.',
		nameRequired: 'Please enter a name.',
		noOrder: 'No order was submitted.',
		saving: 'Saving …',
		unreachable: 'The server could not be reached. Nothing was saved.',
		sessionExpired: 'Your session has expired. Please log in again.',
		dismiss: 'Dismiss'
	},
	toast: {
		linkCreated: (name: string) => `${name} added`,
		linkSaved: (name: string) => `${name} saved`,
		linkDeleted: 'Link deleted',
		categorySaved: 'Category saved',
		categoryDeleted: 'Category deleted',
		settingsSaved: 'Settings saved',
		orderFailed: 'The new order could not be saved.'
	},
	header: {
		search: 'Search …',
		searchLabel: 'Search links',
		searchHit: (name: string) => `Enter opens ${name}. Arrow keys choose another result.`,
		edit: 'Edit',
		editTitle: 'Add, edit and arrange links and categories',
		done: 'Done',
		editing: 'Editing',
		editHint: 'Click a link to edit it, drag it to move it.',
		manageTags: 'Manage tags',
		transfer: 'Import & export',
		settings: 'Settings',
		toggleTheme: 'Toggle theme',
		logout: 'Log out'
	},
	dashboard: {
		uncategorized: 'Uncategorized',
		frequent: 'Frequently used',
		editCategory: (name: string) => `Edit category ${name}`,
		addLinkTo: (name: string) => `Add link to ${name}`,
		addSubcategoryTo: (name: string) => `Add subcategory to ${name}`,
		categoryUp: 'Move category up',
		categoryDown: 'Move category down',
		linkEarlier: (name: string) => `Move ${name} earlier`,
		linkLater: (name: string) => `Move ${name} later`,
		emptyGroup: 'Nothing here yet.',
		addLink: 'Link',
		addCategory: 'Category',
		sortedBy: (mode: string) => `Sorted: ${mode}`,
		noLinks: 'No links yet.',
		firstLink: 'Add your first link',
		importLinks: 'Import links or a backup',
		noMatches: (query: string) => `No matches for “${query}”.`,
		noTagMatches: 'No link has all of the selected tags.',
		resetFilter: 'Reset filter'
	},
	tile: {
		tags: (tags: string) => `Tags: ${tags}`,
		edit: (name: string) => `Edit ${name}`
	},
	linkDialog: {
		titleNew: 'New link',
		titleEdit: 'Edit link',
		url: 'URL',
		urlPlaceholder: 'grafana.home.lan',
		name: 'Name',
		namePlaceholder: 'taken from the page',
		icon: 'Icon',
		modes: {
			auto: { label: 'Automatic', hint: 'The favicon is fetched from the site.' },
			icon: { label: 'Symbol', hint: 'A symbol from the bundled library.' },
			logo: { label: 'Logo', hint: 'The logo of the service, or your own image URL.' }
		},
		noIcon: 'no icon',
		noSymbol: 'no symbol',
		noLogo: 'no logo',
		lookingUp: 'Loading title and icon…',
		reloading: 'Loading …',
		reloadIcon: 'Reload icon',
		reloadFailed: 'The icon could not be loaded.',
		pickSymbol: 'Choose symbol',
		otherSymbol: 'Other symbol',
		pickLogo: 'Choose logo',
		otherLogo: 'Other logo',
		customUrl: 'Or your own image URL',
		customUrlPlaceholder: 'https://example.lan/logo.png',
		category: 'Category',
		tags: 'Tags',
		noTags: 'No tags yet. Create them under',
		noTagsPath: '+ → Manage tags',
		more: 'More',
		description: 'Description'
	},
	categoryDialog: {
		titleNew: 'New category',
		titleEdit: 'Edit category',
		icon: 'Icon',
		pickIcon: 'Choose icon',
		name: 'Name',
		parent: 'Subcategory of',
		noParent: 'None (top level)',
		hasChildren: 'Has subcategories of its own, so it stays at the top.',
		sort: 'Sort links',
		deleteHint:
			'The links are kept and move to “Uncategorized”, subcategories move up to the top level.'
	},
	sortModes: {
		manual: 'Manual',
		name: 'Name (A–Z)',
		clicks: 'Most used'
	},
	iconPicker: {
		title: 'Choose icon',
		search: 'Search icons … (e.g. server, proxmox, house)',
		searchLabel: 'Search icons',
		sets: { all: 'All', lucide: 'Symbols', 'simple-icons': 'Brands' },
		none: 'No icon',
		noResults: (query: string) => `No icon for “${query}”.`,
		credits: 'Lucide (ISC) and Simple Icons (CC0) — bundled, no external requests.'
	},
	logoPicker: {
		title: 'Choose logo',
		search: 'Search services … (e.g. jellyfin, proxmox, nextcloud)',
		searchLabel: 'Search logos',
		noResults: (query: string) => `No logo for “${query}”.`,
		credits: 'dashboard-icons (Apache-2.0) — bundled, no external requests.'
	},
	settings: {
		title: 'Settings',
		layout: 'Layout',
		layouts: { comfortable: 'Tiles', compact: 'Compact', columns: 'Columns' },
		frequent: 'Frequently used',
		rows: { 0: 'Off', 1: '1 row', 2: '2 rows' },
		plates: 'Icon background',
		platesHint: 'A plate behind icons that would otherwise vanish into the background',
		plateOptions: { auto: 'Automatic', off: 'Never' }
	},
	tagDialog: {
		title: 'Manage tags',
		hint: 'New tags get a random colour.',
		changeColor: (name: string) => `Change colour of ${name}`,
		nameOf: (name: string) => `Name of ${name}`,
		confirm: 'Really?',
		deleteTag: (name: string) => `Delete ${name}`,
		color: (color: string) => `Colour ${color}`,
		empty: 'No tags yet. Create the first one below.',
		reroll: 'Pick another colour',
		newTag: 'New tag',
		create: 'Create',
		createFailed: 'Creating failed.'
	},
	transfer: {
		title: 'Import & export',
		backup: 'Backup',
		backupHint: 'Links, categories, tags, click counts and icons in one file. The password is not part of it.',
		download: 'Download backup',
		import: 'Import',
		importHint: 'A Linkify+ backup, or the bookmarks your browser exported as an HTML file.',
		file: 'File to import',
		reading: 'Reading the file …',
		links: (count: number) => (count === 1 ? '1 link' : `${count} links`),
		categories: (count: number) => (count === 1 ? '1 category' : `${count} categories`),
		tags: (count: number) => (count === 1 ? '1 tag' : `${count} tags`),
		folderHint:
			'Folders become categories, and existing ones with the same name are reused. Folders deeper than two levels are merged into the second.',
		duplicates: (count: number) => `${count} already on the dashboard or twice in the file, not selected.`,
		skipped: (count: number) => `${count} skipped because they are not web pages.`,
		selectAll: 'Select all',
		selected: (count: number, total: number) => `${count} of ${total} selected`,
		duplicate: 'already there',
		importCount: (count: number) => (count === 1 ? 'Import 1 link' : `Import ${count} links`),
		importing: 'Importing …',
		imported: (count: number) =>
			`${count === 1 ? '1 link' : `${count} links`} imported. Icons follow in the background.`,
		backupFrom: (date: string) => `Backup from ${date}`,
		backupUndated: 'Backup without a date',
		replaces: (current: string) => `Restoring replaces everything on this dashboard (${current}).`,
		saveFirst: 'Download the current state first',
		restore: 'Restore',
		confirmRestore: 'Really replace everything?',
		restoring: 'Restoring …',
		restored: 'Backup restored',
		importFailed: 'The import failed. Nothing was changed.',
		tooLarge: 'The file is larger than the server accepts. Raise BODY_SIZE_LIMIT and restart.',
		unreadable: 'The file is damaged: it is not valid JSON.',
		unknownFile: 'This is neither a Linkify+ backup nor a bookmark export.',
		newerBackup: 'This backup comes from a newer version of Linkify+. Please update first.',
		damaged: (where: string) => `The backup is damaged at “${where}”. Nothing was changed.`,
		noBookmarks: 'The file contains no links to web pages.',
		nothingSelected: 'No links are selected.'
	},
	login: {
		title: 'Log in',
		prompt: 'Please enter the password to continue.',
		password: 'Password',
		submit: 'Log in',
		submitting: 'Logging in…',
		throttled: 'Too many attempts. Please wait a moment.',
		wrong: 'Wrong password.'
	},
	error: {
		fallback: 'Something went wrong.',
		back: 'Back to the dashboard'
	},
	errors: {
		invalidUrl: 'Please enter a valid URL.',
		categoryGone: 'This category no longer exists. Please reload the page.',
		linkGone: 'This link no longer exists. Please reload the page.',
		tagGone: 'This tag no longer exists. Please reload the page.',
		unknownLink: 'Unknown link.',
		unknownCategory: 'Unknown category.',
		unknownTag: 'Unknown tag.',
		nestedTooDeep: 'Subcategories cannot have subcategories of their own.',
		parentHasChildren: 'This category has subcategories of its own, so it stays at the top.',
		tagExists: (name: string) => `The tag “${name}” already exists.`
	},
	favicon: {
		cert: 'Certificate not trusted (self-signed or expired). For internal services, set LINKIFY_INSECURE_TLS=1 and restart.',
		tls: 'TLS connection failed. Does the service really use https?',
		dns: 'Hostname cannot be resolved. Is it reachable from inside the container?',
		refused: 'Connection refused. Wrong port, or is the service not running?',
		timeout: 'Timed out after 5 seconds.',
		http: 'The page answered with an error (a login may be required).',
		'no-icon': 'The page is reachable but has no usable favicon.',
		network: 'The page could not be reached.'
	}
};

export type Messages = typeof en;
