import { devices, expect, test } from '@playwright/test';

test.use({ ...devices['iPhone 13'], defaultBrowserType: 'chromium' });

test('the header gives the search box a full row on a phone', async ({ page }) => {
	await page.goto('/');
	const viewport = page.viewportSize()!;
	const header = page.getByRole('banner');

	const search = await header.getByRole('searchbox').boundingBox();
	expect(search!.width).toBeGreaterThan(viewport.width - 48);

	// Every button stays on screen and none of them overlaps another.
	const boxes = [];
	for (const button of await header.getByRole('button').all()) {
		const box = (await button.boundingBox())!;
		expect(box.x).toBeGreaterThanOrEqual(0);
		expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
		expect(box.width).toBeGreaterThanOrEqual(40);
		boxes.push(box);
	}
	boxes.sort((a, b) => a.x - b.x);
	for (let i = 1; i < boxes.length; i++) {
		expect(boxes[i].x).toBeGreaterThanOrEqual(boxes[i - 1].x + boxes[i - 1].width);
	}
});

test('form fields do not make a phone zoom in', async ({ page }) => {
	await page.goto('/');
	const size = await page
		.getByRole('banner')
		.getByRole('searchbox')
		.evaluate((input) => parseFloat(getComputedStyle(input).fontSize));
	expect(size).toBeGreaterThanOrEqual(16);
});
