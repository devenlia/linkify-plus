-- Categories can sit inside another category (one level deep, enforced by the
-- actions), and each one chooses how its links are ordered. Deleting a parent
-- promotes its subcategories instead of taking them along.
ALTER TABLE categories ADD COLUMN parent_id INTEGER REFERENCES categories (id) ON DELETE SET NULL;
ALTER TABLE categories ADD COLUMN sort_mode TEXT NOT NULL DEFAULT 'manual';

CREATE INDEX idx_categories_parent ON categories (parent_id, sort_index);
