import { readFile } from 'node:fs/promises';
import { expect, test, type Page } from '@playwright/test';
import { createCategory, createLink, section, SELF_URL, setEditMode, tile, unique } from './fixtures';

async function openTransfer(page: Page) {
	await setEditMode(page, true);
	await page.getByRole('banner').getByRole('button', { name: 'Import & export' }).click();
	const dialog = page.getByRole('dialog', { name: 'Import & export' });
	await expect(dialog).toBeVisible();
	return dialog;
}

const file = (name: string, content: string) => ({
	name,
	mimeType: name.endsWith('.json') ? 'application/json' : 'text/html',
	buffer: Buffer.from(content)
});

test('bookmarks are previewed, chosen and imported', async ({ page }) => {
	await page.goto('/');
	const [folder, sub] = [unique('Ordner'), unique('Unter')];
	const [one, two, three] = [unique('Eins'), unique('Zwei'), unique('Drei')];
	const existing = `${SELF_URL}?${encodeURIComponent(unique('x'))}`;
	await createLink(page, { name: unique('Da'), url: existing });

	const dialog = await openTransfer(page);
	await dialog.getByLabel('File to import').setInputFiles(
		file(
			'bookmarks.html',
			`<!DOCTYPE NETSCAPE-Bookmark-file-1><DL><p>
			<DT><H3>${folder}</H3><DL><p>
				<DT><A HREF="${SELF_URL}?${encodeURIComponent(one)}">${one}</A>
				<DT><A HREF="${SELF_URL}?${encodeURIComponent(two)}">${two}</A>
				<DT><A HREF="${existing}">Known</A>
				<DT><A HREF="javascript:void(0)">Bookmarklet</A>
				<DT><H3>${sub}</H3><DL><p>
					<DT><A HREF="${SELF_URL}?${encodeURIComponent(three)}">${three}</A>
				</DL><p>
			</DL><p></DL>`
		)
	);

	await expect(dialog.getByText('3 of 4 selected')).toBeVisible();
	await expect(dialog.getByText('1 skipped')).toBeVisible();
	await dialog.getByText(folder, { exact: false }).first().click();
	await expect(dialog.getByRole('checkbox', { name: /Known/ })).not.toBeChecked();
	await dialog.getByRole('checkbox', { name: new RegExp(two) }).uncheck();
	await dialog.getByRole('button', { name: 'Import 2 links' }).click();
	await expect(dialog).toBeHidden();
	await setEditMode(page, false);

	const group = section(page, folder);
	await expect(tile(group, one)).toBeVisible();
	await expect(tile(group, two)).toHaveCount(0);
	await expect(tile(section(page, sub), three)).toBeVisible();
	// Icons are fetched after the response and appear without a reload.
	await expect(tile(group, one).locator('img[src^="/icons/"]')).toBeVisible();
});

test('a backup brings back what was there, also beyond 512 KB', async ({ page }) => {
	await page.goto('/');
	const category = unique('Sicherung');
	const [kept, later] = [unique('Bleibt'), unique('Danach')];
	await createCategory(page, category);
	await createLink(page, { name: kept, category });

	let dialog = await openTransfer(page);
	const download = page.waitForEvent('download');
	await dialog.getByRole('link', { name: 'Download backup' }).click();
	const saved = await download;
	expect(saved.suggestedFilename()).toMatch(/^linkify-plus-.*\.json$/);
	const backup = JSON.parse(await readFile(await saved.path(), 'utf8'));
	await dialog.getByRole('button', { name: 'Close' }).click();
	await setEditMode(page, false);

	await createLink(page, { name: later, category });
	dialog = await openTransfer(page);
	// An unknown field is ignored; it only makes the file large.
	backup.padding = 'x'.repeat(2_000_000);
	await dialog.getByLabel('File to import').setInputFiles(file('backup.json', JSON.stringify(backup)));
	await expect(dialog.getByText(/^Backup from/)).toBeVisible();
	await expect(dialog.getByText(/replaces everything/)).toBeVisible();

	// A double click only arms the button.
	await dialog.getByRole('button', { name: 'Restore', exact: true }).dblclick();
	const confirm = dialog.getByRole('button', { name: 'Really replace everything?' });
	await expect(confirm).toBeVisible();
	await expect(dialog).toBeVisible();
	await confirm.click();
	await expect(dialog).toBeHidden();
	await setEditMode(page, false);

	await expect(tile(section(page, category), kept)).toBeVisible();
	await expect(tile(page, later)).toHaveCount(0);
});

test('a file that cannot be used says why', async ({ page }) => {
	await page.goto('/');
	const dialog = await openTransfer(page);
	const input = dialog.getByLabel('File to import');
	await input.setInputFiles(file('page.html', '<p>Hello</p>'));
	await expect(dialog.getByRole('alert')).toContainText('neither a Linkify+ backup nor a bookmark export');
	await input.setInputFiles(file('huge.json', `{"x":"${'x'.repeat(33 * 1024 * 1024)}"}`));
	await expect(dialog.getByRole('alert')).toContainText('BODY_SIZE_LIMIT');
});
