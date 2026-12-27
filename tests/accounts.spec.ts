import { expect, test } from '@playwright/test';
import { api, app, expectFits, newPage, open, openSettings, PASSWORD, server, setUp, shot, useServer, web } from './server';

useServer();

test('invites someone, changes their access and resets their password', async ({ browser }) => {
	const admin = await newPage(browser);
	await setUp(admin);
	await expectFits(admin);
	await shot(admin, 'home');
	await openSettings(admin, 'People');
	await admin.getByLabel('Who is it for?').fill('Ana');
	await admin.getByRole('button', { name: 'Create invite link' }).click();
	const invite = await admin.getByLabel('Invite link for Ana').inputValue();
	await expect(admin.getByRole('button', { name: 'Cancel invite for Ana' })).toBeVisible();

	const ana = await newPage(browser);
	await ana.goto(invite);
	await expect(ana.getByRole('heading', { name: 'Join Home' })).toBeVisible();
	await shot(ana, 'join');
	await ana.getByLabel('Username').fill('ana');
	await ana.getByLabel('Password', { exact: true }).fill(PASSWORD);
	await ana.getByRole('button', { name: 'Create account' }).click();
	await expect(ana.getByText('Signed in as ana')).toBeVisible();
	await expect(ana.getByRole('heading', { name: 'People' })).toHaveCount(0);

	// A used link explains itself.
	const late = await newPage(browser);
	await late.goto(invite);
	await expect(late.getByRole('alert')).toContainText('already used');

	await admin.reload();
	await admin.getByText('ana', { exact: false }).filter({ hasText: 'Listener' }).first().click();
	const upload = admin.getByRole('group', { name: 'Access for ana' }).getByLabel('Add music');
	const saved = admin.waitForResponse((r) => r.request().method() === 'PATCH');
	await expectFits(admin);
	await shot(admin, 'people');
	await upload.check();
	expect((await saved).status()).toBe(200);
	await admin.reload();
	await admin.locator('summary', { hasText: 'ana' }).click();
	await expect(upload).toBeChecked();
	await expectFits(admin);
	if (process.env.SHOTS) {
		await admin.screenshot({ path: `${process.env.SHOTS}/people-${test.info().project.name}.png`, fullPage: true });
	}

	await admin.getByRole('group', { name: 'Access for ana' }).getByRole('button', { name: /reset link/ }).click();
	const reset = await admin.getByLabel(/Password reset link for ana/).inputValue();
	await late.goto(reset);
	await late.reload(); // Only the part after # changed, and the tab showed an error.
	await expect(late.getByText('For ana on')).toBeVisible();
	await late.getByLabel('Password', { exact: true }).fill('a whole new password');
	await late.getByRole('button', { name: 'Save password' }).click();
	await expect(late.getByText('Signed in as ana')).toBeVisible();

	// The reset ended Ana's old session, which she notices at the next request.
	await ana.getByRole('link', { name: 'Account' }).click();
	await expect(ana.getByRole('button', { name: 'Sign in' })).toBeVisible();
});

test('stays signed in through expiry, several tabs and being offline', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	const second = await page.context().newPage();

	// Both tabs find an expired token at once. Without turns, the server would see theft and end the session.
	await page.evaluate(
		() =>
			new Promise<void>((done, fail) => {
				const open = indexedDB.open('cantus');
				open.onerror = fail;
				open.onsuccess = () => {
					const store = open.result.transaction('sessions', 'readwrite').objectStore('sessions');
					store.getAll().onsuccess = (event) => {
						const [row] = (event.target as IDBRequest).result;
						store.put({ ...row, accessExpiresAt: 0 }).onsuccess = () => (open.result.close(), done());
					};
				};
			})
	);
	await Promise.all([page.goto(`${app}/settings?tab=account`), second.goto(`${app}/settings?tab=account`)]);
	for (const tab of [page, second]) {
		await expect(tab.getByText('This device', { exact: true })).toBeVisible();
	}
	await expectFits(page);
	await shot(page, 'settings');

	// The arrow keys go through the tabs, and a reload stays on the chosen one.
	// Phones have the account on a screen of its own instead.
	const tab = (name: string) => page.getByRole('tab', { name });
	if (test.info().project.name === 'phone') {
		await expect(tab('General')).toBeHidden();
		await page.locator('main').getByRole('link', { name: 'Settings', exact: true }).click();
		await expect(tab('General')).toHaveAttribute('aria-selected', 'true');
		await expect(tab('Account')).toBeHidden();
		await tab('Server').click();
		await tab('Server').press('ArrowRight');
	} else {
		await tab('Account').press('ArrowRight');
	}
	await expect(tab('General')).toBeFocused();
	await expect(page.getByRole('heading', { name: 'Look' })).toBeVisible();
	await expect(page.getByRole('heading', { name: 'Password' })).toBeHidden();
	await tab('Server').click();
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Backups' })).toBeVisible();
	await expect(tab('Server')).toHaveAttribute('aria-selected', 'true');

	await page.waitForFunction(() => !!navigator.serviceWorker.controller);
	server.kill();
	await web.close();
	await page.goto(app);
	await expect(page.getByText('Signed in as root')).toBeVisible();
	await page.waitForFunction(() => [...document.fonts].some((font) => font.status === 'loaded'));

	// Signing out works offline, and reaches the other tab.
	await page.getByRole('link', { name: 'Account' }).click();
	await expect(page.getByRole('alert')).toContainText('Could not reach the server');
	await page.getByRole('button', { name: 'Sign out of this device' }).click();
	await expect(second.getByRole('button', { name: 'Sign in' })).toBeVisible();
});
