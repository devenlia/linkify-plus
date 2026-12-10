import { expect, test as setup } from '@playwright/test';
import { AUTH_STATE, PASSWORD } from '../../playwright.config';

// Logs in once and shares the session with every other test, which also keeps
// the run well below the login throttle.
setup('log in', async ({ page }) => {
	await page.goto('/login');
	await page.getByLabel('Password').fill(PASSWORD);
	await page.getByRole('button', { name: 'Log in', exact: true }).click();
	await expect(page).toHaveURL('/');
	await page.context().storageState({ path: AUTH_STATE });
});
