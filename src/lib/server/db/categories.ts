import { isSortMode, type Category, type SortMode } from '#lib/types.ts';
import { db, now, tx } from './index';

type Row = {
	id: number;
	name: string;
	icon: string | null;
	sort_index: number;
	parent_id: number | null;
	sort_mode: string;
};

const toCategory = (row: Row): Category => ({
	id: row.id,
	name: row.name,
	icon: row.icon,
	sortIndex: row.sort_index,
	parentId: row.parent_id,
	sortMode: isSortMode(row.sort_mode) ? row.sort_mode : 'manual'
});

const SELECT = 'SELECT id, name, icon, sort_index, parent_id, sort_mode FROM categories';

/**
 * Flat list, ordered so that it can be rendered as is: every top-level
 * category is followed by its own subcategories.
 */
export function listCategories(): Category[] {
	const rows = (db.prepare(`${SELECT} ORDER BY sort_index, id`).all() as Row[]).map(toCategory);
	const children = new Map<number, Category[]>();
	for (const row of rows) {
		if (row.parentId === null) continue;
		const list = children.get(row.parentId);
		if (list) list.push(row);
		else children.set(row.parentId, [row]);
	}
	return rows
		.filter((row) => row.parentId === null)
		.flatMap((row) => [row, ...(children.get(row.id) ?? [])]);
}

export function getCategory(id: number): Category | undefined {
	const row = db.prepare(`${SELECT} WHERE id = ?`).get(id) as Row | undefined;
	return row && toCategory(row);
}

export function categoryExists(id: number): boolean {
	return Boolean(db.prepare('SELECT 1 FROM categories WHERE id = ?').get(id));
}

export function hasChildren(id: number): boolean {
	return Boolean(db.prepare('SELECT 1 FROM categories WHERE parent_id = ?').get(id));
}

export type CategoryInput = {
	name: string;
	icon: string | null;
	parentId: number | null;
	sortMode: SortMode;
};

export function createCategory(name: string, icon: string | null): number;
export function createCategory(input: CategoryInput): number;
export function createCategory(nameOrInput: string | CategoryInput, icon: string | null = null): number {
	const input: CategoryInput =
		typeof nameOrInput === 'string'
			? { name: nameOrInput, icon, parentId: null, sortMode: 'manual' }
			: nameOrInput;
	// Appended at the end of its siblings, in one statement so it also works
	// inside a caller's transaction.
	const result = db
		.prepare(
			`INSERT INTO categories (name, icon, parent_id, sort_mode, sort_index, created_at)
			 VALUES (?, ?, ?, ?, (SELECT COALESCE(MAX(sort_index), -1) + 1 FROM categories WHERE parent_id IS ?), ?)`
		)
		.run(input.name, input.icon, input.parentId, input.sortMode, input.parentId, now());
	return Number(result.lastInsertRowid);
}

/** Returns false when the category no longer exists. */
export function updateCategory(id: number, input: CategoryInput): boolean {
	// A move to another parent appends it there instead of keeping an index
	// that means something else among the new siblings.
	const result = db
		.prepare(
			`UPDATE categories SET name = ?, icon = ?, sort_mode = ?,
			   sort_index = CASE WHEN parent_id IS ? THEN sort_index
			     ELSE (SELECT COALESCE(MAX(sort_index), -1) + 1 FROM categories WHERE parent_id IS ?) END,
			   parent_id = ?
			 WHERE id = ?`
		)
		.run(input.name, input.icon, input.sortMode, input.parentId, input.parentId, input.parentId, id);
	return Number(result.changes) > 0;
}

/**
 * Links of the category are kept and fall back to the "uncategorised" group;
 * its subcategories become top-level categories (the foreign key does both).
 */
export function deleteCategory(id: number): void {
	db.prepare('DELETE FROM categories WHERE id = ?').run(id);
}

/** Orders one set of siblings; ids that are not passed keep their index. */
export function reorderCategories(orderedIds: number[]): void {
	const stmt = db.prepare('UPDATE categories SET sort_index = ? WHERE id = ?');
	tx(() => orderedIds.forEach((id, index) => stmt.run(index, id)));
}
