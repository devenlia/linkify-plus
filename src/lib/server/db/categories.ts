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

export function createCategory(name: string, icon: string | null): number {
	const { max } = db.prepare('SELECT COALESCE(MAX(sort_index), -1) AS max FROM categories').get() as {
		max: number;
	};
	const result = db
		.prepare('INSERT INTO categories (name, icon, sort_index, created_at) VALUES (?, ?, ?, ?)')
		.run(name, icon, max + 1, now());
	return Number(result.lastInsertRowid);
}

export function updateCategory(id: number, name: string, icon: string | null): void {
	db.prepare('UPDATE categories SET name = ?, icon = ? WHERE id = ?').run(name, icon, id);
}

/** Links of the category are kept and fall back to the "uncategorised" group. */
export function deleteCategory(id: number): void {
	db.prepare('DELETE FROM categories WHERE id = ?').run(id);
}

export function reorderCategories(orderedIds: number[]): void {
	const stmt = db.prepare('UPDATE categories SET sort_index = ? WHERE id = ?');
	tx(() => orderedIds.forEach((id, index) => stmt.run(index, id)));
}
