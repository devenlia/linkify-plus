import { expect, test, type Page } from '@playwright/test';
import {
	createCategory,
	createLink,
	order,
	saveSettings,
	section,
	SELF_URL,
	setEditMode,
	tile,
	unique
} from './fixtures';

// All tests share one database, so every test here leaves the defaults behind.
test.afterEach(async ({ page }) => {
	await page.goto('/');
	await saveSettings(page, ['Compact', '1 row', 'Automatic']);
});

test('"Frequently used" can be switched off', async ({ page, context }) => {
	await page.goto('/');
	const name = unique('Oft');
	await createLink(page, { name, url: SELF_URL });

	const popup = context.waitForEvent('page');
	await tile(page, name).first().click();
	await (await popup).close();
	await expect.poll(async () => {
		await page.reload();
		return page.getByRole('region', { name: 'Frequently used' }).count();
	}).toBe(1);

	await saveSettings(page, ['Off']);
	await expect(page.getByRole('region', { name: 'Frequently used' })).toHaveCount(0);
	await page.reload();
	await expect(page.getByRole('region', { name: 'Frequently used' })).toHaveCount(0);
});

test('one-line tiles in "Frequently used" keep room around the icon', async ({ page, context }) => {
	await page.goto('/');
	const name = unique('Rand');
	await createLink(page, { name, url: SELF_URL });
	const popup = context.waitForEvent('page');
	await tile(page, name).first().click();
	await (await popup).close();
	const frequent = page.getByRole('region', { name: 'Frequently used' });
	await expect.poll(async () => {
		await page.reload();
		return frequent.count();
	}).toBe(1);

	// The tile used to collapse to the height of its icon here, unlike in the
	// category grids, which stretch their rows.
	for (const layout of ['Compact', 'Columns']) {
		await saveSettings(page, [layout]);
		const link = frequent.locator('a[href]').first();
		const box = (await link.boundingBox())!;
		const icon = (await link.locator('img, svg, span').first().boundingBox())!;
		expect(box.height, layout).toBeGreaterThanOrEqual(44);
		expect(icon.y - box.y, layout).toBeGreaterThanOrEqual(6);
		expect(box.y + box.height - (icon.y + icon.height), layout).toBeGreaterThanOrEqual(6);
	}
});

test('the column layout still shows and edits links', async ({ page }) => {
	await page.goto('/');
	const category = unique('Spalte');
	const name = unique('Zeile');
	await createCategory(page, category);
	await createLink(page, { name, category });

	await saveSettings(page, ['Columns']);
	const group = section(page, category);
	await expect(tile(group, name)).toBeVisible();

	await setEditMode(page, true);
	await group.getByRole('button', { name: `Edit ${name}` }).click();
	await expect(page.getByRole('dialog', { name: 'Edit link' })).toBeVisible();
});

test('a category can become a subcategory and sort its links by name', async ({ page }) => {
	await page.goto('/');
	const parent = unique('Eltern');
	const child = unique('Kind');
	await createCategory(page, parent);
	await createCategory(page, child);
	const [b, a] = [`B ${unique('Link')}`, `A ${unique('Link')}`];
	await createLink(page, { name: b, category: child });
	await createLink(page, { name: a, category: child });
	await expect.poll(() => order(section(page, child))).toEqual([b, a]);

	await setEditMode(page, true);
	await page.getByRole('button', { name: `Edit category ${child}` }).click();
	const dialog = page.getByRole('dialog', { name: 'Edit category' });
	await dialog.getByLabel('Subcategory of').selectOption({ label: parent });
	await dialog.getByLabel('Sort links').selectOption({ label: 'Name (A–Z)' });
	await dialog.getByRole('button', { name: 'Save', exact: true }).click();
	await expect(dialog).toBeHidden();

	const nested = section(page, parent).getByRole('region', { name: child, exact: true });
	await expect(nested).toBeVisible();
	await expect.poll(() => order(nested)).toEqual([a, b]);
	await expect(nested.getByRole('heading', { level: 3 })).toHaveText(child);
});

/** Left edge of every top-level card, by its heading. */
async function cardLefts(page: Page): Promise<Map<string, number>> {
	const cards = page.locator('main section:not(section section)');
	const result = new Map<string, number>();
	for (const card of await cards.all()) {
		const name = (await card.getByRole('heading', { level: 2 }).textContent())?.trim() ?? '';
		const box = await card.boundingBox();
		if (box) result.set(name, Math.round(box.x));
	}
	return result;
}

test('the column view uses the width and holds still while dragging', async ({ page }) => {
	await page.setViewportSize({ width: 1920, height: 1000 });
	await page.goto('/');
	const names = [1, 2, 3, 4, 5].map((index) => unique(`Spalte ${index}`));
	for (const name of names) await createCategory(page, name);
	const [first, second] = names;
	const [one, two] = [unique('Eins'), unique('Zwei')];
	await createLink(page, { name: one, category: first });
	await createLink(page, { name: two, category: second });
	await saveSettings(page, ['Columns']);

	// The full width, not a 72rem strip: five columns of at least 20rem fit
	// into 1920px, and with at least five cards all five are used.
	const before = await cardLefts(page);
	expect(new Set(before.values()).size).toBe(5);

	await setEditMode(page, true);
	const arranged = await cardLefts(page);

	// Drag the link over the other card: the preview moves it there, and no
	// card may change its column while that happens.
	const source = (await tile(section(page, first), one).boundingBox())!;
	await page.mouse.move(source.x + source.width / 2, source.y + source.height / 2);
	await page.mouse.down();
	// On its way the link previews in every card it crosses, which can push the
	// target card down; aim at wherever the target is now until it arrives.
	await expect(async () => {
		const target = (await tile(section(page, second), two).boundingBox())!;
		await page.mouse.move(target.x + target.width / 2, target.y + target.height / 2, { steps: 8 });
		expect(await order(section(page, second))).toContain(one);
	}).toPass({ timeout: 5000 });
	expect(await cardLefts(page)).toEqual(arranged);

	// Released outside every list: nothing is saved.
	const header = (await page.getByRole('banner').boundingBox())!;
	await page.mouse.move(header.x + 10, header.y + header.height / 2, { steps: 5 });
	await page.mouse.up();
	await expect.poll(() => order(section(page, first))).toEqual([one]);
	await setEditMode(page, false);
});
