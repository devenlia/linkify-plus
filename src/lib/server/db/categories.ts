import type { Category } from '$lib/types';
import { db, now, tx } from './index';

type Row = { id: number; name: string; icon: string | null; sort_index: number };

const toCategory = (row: Row): Category => ({
	id: row.id,
	name: row.name,
	icon: row.icon,
	sortIndex: row.sort_index
});

export function listCategories(): Category[] {
	const rows = db
		.prepare('SELECT id, name, icon, sort_index FROM categories ORDER BY sort_index, id')
		.all() as Row[];
	return rows.map(toCategory);
}

export function categoryExists(id: number): boolean {
	return Boolean(db.prepare('SELECT 1 FROM categories WHERE id = ?').get(id));
}

export function createCategory(name: string, icon: string | null): number {
	const { max } = db.prepare('SELECT COALESCE(MAX(sort_index), -1) AS max FROM categories').get() as {
		max: number;
	};
	const result = db
		.prepare('INSERT INTO categories (name, icon, sort_index, created_at) VALUES (?, ?, ?, ?)')
		.run(name, icon, max + 1, now());
	return Number(result.lastInsertRowid);
}

/** Returns false when the category no longer exists. */
export function updateCategory(id: number, name: string, icon: string | null): boolean {
	const result = db.prepare('UPDATE categories SET name = ?, icon = ? WHERE id = ?').run(name, icon, id);
	return Number(result.changes) > 0;
}

/** Links of the category are kept and fall back to the "uncategorised" group. */
export function deleteCategory(id: number): void {
	db.prepare('DELETE FROM categories WHERE id = ?').run(id);
}

export function reorderCategories(orderedIds: number[]): void {
	const stmt = db.prepare('UPDATE categories SET sort_index = ? WHERE id = ?');
	tx(() => orderedIds.forEach((id, index) => stmt.run(index, id)));
}
