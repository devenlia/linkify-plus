import { expect, test, type Page } from '@playwright/test';
import { createCategory, createLink, openAddMenu, tile, unique } from './fixtures';

/**
 * Text in the dashboard whose contrast against its background is below
 * WCAG AA (4.5:1). Walks up to the first opaque background; ignores text
 * that is not shown, and tag chips, which carry user-picked colours.
 */
function lowContrast(page: Page, root: string): Promise<string[]> {
	return page.evaluate((root) => {
		const parse = (value: string): number[] => {
			const canvas = document.createElement('canvas').getContext('2d')!;
			canvas.fillStyle = value;
			canvas.fillRect(0, 0, 1, 1);
			return [...canvas.getImageData(0, 0, 1, 1).data];
		};
		const luminance = ([r, g, b]: number[]) => {
			const c = [r, g, b].map((v) => {
				const s = v / 255;
				return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
			});
			return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
		};
		const background = (element: Element | null): number[] => {
			for (let node = element; node; node = node.parentElement) {
				const color = parse(getComputedStyle(node).backgroundColor);
				if (color[3] === 255) return color;
			}
			return parse(getComputedStyle(document.body).backgroundColor);
		};
		const hidden = (element: Element | null): boolean => {
			for (let node = element; node; node = node.parentElement) {
				const style = getComputedStyle(node);
				if (style.opacity === '0' || style.visibility === 'hidden') return true;
			}
			return false;
		};

		const found: string[] = [];
		const walker = document.createTreeWalker(document.querySelector(root)!, NodeFilter.SHOW_TEXT);
		for (let text = walker.nextNode(); text; text = walker.nextNode()) {
			const element = text.parentElement!;
			if (!text.textContent!.trim() || element.closest('.tag-chip, .sr-only') || hidden(element)) continue;
			const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
			const value = ratio(luminance(parse(getComputedStyle(element).color)), luminance(background(element)));
			if (value < 4.5) found.push(`${text.textContent!.trim()} (${value.toFixed(2)})`);
		}
		return Promise.resolve(found);
	}, root);
}

test('a tile tooltip starts with the full name', async ({ page }) => {
	await page.goto('/');
	const name = unique('Ein sehr langer Name, den keine Kachel ganz zeigen kann');
	await createLink(page, { name });
	await expect(tile(page, name).first()).toHaveAttribute('title', new RegExp(`^${name}\\n`));
});

for (const scheme of ['light', 'dark'] as const) {
	test(`secondary text is readable in ${scheme} mode`, async ({ page }) => {
		await page.emulateMedia({ colorScheme: scheme });
		await page.goto('/');
		// A category with nothing in it shows its count and the empty hint.
		await createCategory(page, unique('Leer'));
		await page.evaluate((dark) => document.documentElement.classList.toggle('dark', dark), scheme === 'dark');
		expect(await lowContrast(page, 'main')).toEqual([]);

		await openAddMenu(page, 'Link');
		await expect(page.getByRole('dialog', { name: 'New link' })).toBeVisible();
		expect(await lowContrast(page, 'dialog[open]')).toEqual([]);
	});
}

test.afterEach(async ({ page }) => {
	await page.evaluate(() => document.documentElement.classList.remove('dark')).catch(() => {});
});

