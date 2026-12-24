// Draws the installed app's icons from the logo. Run `pnpm icons` after changing src/lib/logo/draw.ts.
import { chromium } from '@playwright/test';
import { draw, DUSK } from '../src/lib/logo/draw.ts';

const icons = [
	['icon-192', 192, false],
	['icon-512', 512, false],
	['icon-maskable-512', 512, true],
	['apple-touch-icon', 180, true]
];

const browser = await chromium.launch();
for (const [name, size, square] of icons) {
	const page = await browser.newPage({ viewport: { width: size, height: size } });
	await page.setContent(`<style>body { margin: 0 } svg { display: block }</style>${draw('record', DUSK, { id: 'icon', square })}`);
	await page.screenshot({ path: `static/${name}.png`, omitBackground: true });
}
await browser.close();
