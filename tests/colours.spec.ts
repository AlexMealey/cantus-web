import { expect, test } from '@playwright/test';
import { expectFits, newPage, open, setUp, shot, useServer } from './server';

useServer();

test('picks a ready-made colour or mixes one', async ({ browser }) => {
	const page = await newPage(browser);
	await setUp(page);
	await open(page, 'Settings');
	const picker = page.getByRole('group', { name: 'My colour' });
	const shades = picker.getByRole('slider', { name: 'Shade' });
	const accent = () => page.evaluate(() => document.documentElement.style.getPropertyValue('--accent'));
	await expect(picker.getByLabel('Coral')).toBeChecked();
	await expect(shades).toBeHidden();
	await picker.getByLabel('Teal').check();
	expect(await accent()).toBe('#5fd3c8');
	await shot(page, 'colours');

	// Opening the mixer keeps the colour until something is moved.
	await picker.getByLabel('Custom colour').check();
	expect(await accent()).toBe('#5fd3c8');
	await picker.getByLabel('Hue').fill('300');
	await expect(picker.getByLabel('Colour code')).toHaveValue('#d35fd3');
	const box = (await picker.locator('.shades').boundingBox())!;
	await page.mouse.move(box.x + 20, box.y + 20);
	await page.mouse.down();
	await page.mouse.move(box.x + box.width / 2, box.y + 500); // Past the edge
	await page.mouse.up();
	await expect(picker.getByLabel('Colour code')).toHaveValue('#000000');
	// Black has no hue, but the mixer remembers it.
	await expect(picker.getByLabel('Hue')).toHaveValue('300');
	await shades.focus();
	for (let i = 0; i < 10; i++) await page.keyboard.press('Shift+ArrowUp');
	await expect(picker.getByLabel('Colour code')).toHaveValue(/^#ff(7f|80)ff$/);
	await expectFits(page);
	await picker.scrollIntoViewIfNeeded();
	await shot(page, 'colours-custom');

	const code = picker.getByLabel('Colour code');
	await code.fill('nope');
	await expect(code).toHaveAttribute('aria-invalid', 'true');
	await code.fill('#9cf');
	await code.press('Tab');
	await expect(code).toHaveValue('#99ccff');
	await page.reload();
	await expect(picker.getByLabel('Custom colour')).toBeChecked();
	await expect(code).toHaveValue('#99ccff');
	await picker.getByLabel('Coral').check();
	await expect(code).toBeHidden();
	expect(await accent()).toBe('#ff7d5c');
});
