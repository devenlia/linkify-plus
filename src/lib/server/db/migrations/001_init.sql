CREATE TABLE settings (
	key   TEXT PRIMARY KEY,
	value TEXT NOT NULL
);

CREATE TABLE categories (
	id         INTEGER PRIMARY KEY,
	name       TEXT    NOT NULL,
	icon       TEXT,
	sort_index INTEGER NOT NULL DEFAULT 0,
	created_at INTEGER NOT NULL
);

CREATE TABLE icons (
	id         INTEGER PRIMARY KEY,
	origin     TEXT    NOT NULL UNIQUE,
	hash       TEXT,
	mime       TEXT,
	data       BLOB,
	fetched_at INTEGER NOT NULL
);

CREATE INDEX idx_icons_hash ON icons (hash);

CREATE TABLE links (
	id             INTEGER PRIMARY KEY,
	category_id    INTEGER REFERENCES categories (id) ON DELETE SET NULL,
	name           TEXT    NOT NULL,
	url            TEXT    NOT NULL,
	description    TEXT,
	icon_id        INTEGER REFERENCES icons (id) ON DELETE SET NULL,
	icon_override  TEXT,
	sort_index     INTEGER NOT NULL DEFAULT 0,
	click_count    INTEGER NOT NULL DEFAULT 0,
	last_opened_at INTEGER,
	created_at     INTEGER NOT NULL,
	updated_at     INTEGER NOT NULL
);

CREATE INDEX idx_links_category ON links (category_id, sort_index);

CREATE TABLE tags (
	id   INTEGER PRIMARY KEY,
	name TEXT NOT NULL UNIQUE COLLATE NOCASE
);

CREATE TABLE link_tags (
	link_id INTEGER NOT NULL REFERENCES links (id) ON DELETE CASCADE,
	tag_id  INTEGER NOT NULL REFERENCES tags (id) ON DELETE CASCADE,
	PRIMARY KEY (link_id, tag_id)
);

CREATE INDEX idx_link_tags_tag ON link_tags (tag_id);
