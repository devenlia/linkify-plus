import { expect, test, type Locator, type Page } from '@playwright/test';
import { createCategory, createLink, order, section, tile, unique, setEditMode } from './fixtures';

async function setup(page: Page): Promise<{ name: string; group: Locator; links: string[] }> {
	await page.goto('/');
	const name = unique('Reihenfolge');
	await createCategory(page, name);
	const links = [unique('Eins'), unique('Zwei'), unique('Drei')];
	for (const link of links) await createLink(page, { name: link, category: name });
	await setEditMode(page, true);
	return { name, group: section(page, name), links };
}

test('the arrow buttons move a link and the order sticks', async ({ page }) => {
	const { name, group, links } = await setup(page);
	const [one, two, three] = links;

	// The keyboard path: the buttons show once one of them has keyboard focus.
	const earlier = page.getByRole('button', { name: `Move ${three} earlier` });
	await tile(group, three).focus();
	await page.keyboard.press('Tab');
	await page.keyboard.press('Tab');
	await expect(earlier).toBeFocused();
	await expect(earlier).toHaveCSS('opacity', '1');
	await page.keyboard.press('Enter');
	await expect.poll(() => order(group)).toEqual([one, three, two]);

	await page.reload();
	await expect.poll(() => order(section(page, name))).toEqual([one, three, two]);
});

test('dragging a link onto another saves the new order', async ({ page }) => {
	const { name, group, links } = await setup(page);
	const [one, two, three] = links;

	await tile(group, three).dragTo(tile(group, one));
	await expect.poll(() => order(group)).toEqual([three, one, two]);

	await page.reload();
	await expect.poll(() => order(section(page, name))).toEqual([three, one, two]);
});

test('a drag dropped outside every category is not saved', async ({ page }) => {
	const { name, group, links } = await setup(page);
	const [one, , three] = links;

	// Over another tile first, so the preview has already changed …
	const source = await tile(group, three).boundingBox();
	const target = await tile(group, one).boundingBox();
	await page.mouse.move(source!.x + source!.width / 2, source!.y + source!.height / 2);
	await page.mouse.down();
	await page.mouse.move(target!.x + target!.width / 2, target!.y + target!.height / 2, { steps: 5 });
	await page.mouse.move(target!.x + target!.width / 2 + 2, target!.y + target!.height / 2, { steps: 2 });
	// … then released on the header, where nothing accepts a drop.
	const header = await page.getByRole('banner').boundingBox();
	await page.mouse.move(header!.x + 10, header!.y + header!.height / 2, { steps: 5 });
	await page.mouse.up();

	await expect.poll(() => order(group)).toEqual(links);
	await page.reload();
	await expect.poll(() => order(section(page, name))).toEqual(links);
});

test('categories move up and down', async ({ page }) => {
	await page.goto('/');
	const first = unique('Oben');
	const second = unique('Unten');
	await createCategory(page, first);
	await createCategory(page, second);
	await setEditMode(page, true);

	const headings = () =>
		page.getByRole('region').getByRole('heading', { level: 2 }).allTextContents();
	const position = async (name: string) => (await headings()).map((h) => h.trim()).indexOf(name);

	const before = await position(second);
	await section(page, second).getByRole('button', { name: 'Move category up' }).click();
	await expect.poll(() => position(second)).toBe(before - 1);
	await expect.poll(() => position(first)).toBe(before);
});
