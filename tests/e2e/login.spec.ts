import { expect, test } from '@playwright/test';
import { PASSWORD } from '../../playwright.config';

// These tests need a browser without the shared session.
test.use({ storageState: { cookies: [], origins: [] } });

test('sends a visitor to the login and back to where they were going', async ({ page }) => {
	await page.goto('/?from=bookmark');
	await expect(page).toHaveURL('/login?redirectTo=%2F%3Ffrom%3Dbookmark');

	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByRole('button', { name: 'Log in', exact: true }).click();
	await expect(page).toHaveURL('/?from=bookmark');
});

test('rejects a wrong password', async ({ page }) => {
	await page.goto('/login');
	await page.getByLabel('Password').fill('wrong');
	await page.getByRole('button', { name: 'Log in', exact: true }).click();
	await expect(page.getByRole('alert')).toHaveText('Wrong password.');
	await expect(page).toHaveURL('/login');
});

test('never redirects to another host after login', async ({ page }) => {
	// `/\evil.example` is read by browsers as `//evil.example`.
	await page.goto('/login?redirectTo=%2F%5Cevil.example');
	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByRole('button', { name: 'Log in', exact: true }).click();
	await expect(page).toHaveURL('/');
});

test('logs out', async ({ page }) => {
	await page.goto('/login');
	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByRole('button', { name: 'Log in', exact: true }).click();
	await expect(page).toHaveURL('/');

	await page.getByRole('button', { name: 'Log out', exact: true }).click();
	await expect(page).toHaveURL('/login');
	await page.goto('/');
	await expect(page).toHaveURL(/\/login/);
});
