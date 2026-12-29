import { defineConfig, devices } from '@playwright/test';

// Draws the README's pictures. Not a test, so it is not in `tests` and does not run in CI.
export default defineConfig({
	testDir: '.',
	testMatch: 'showcase.spec.ts',
	outputDir: '../test-results/playwright',
	timeout: 300_000,
	workers: 1,
	use: { actionTimeout: 15_000 },
	projects: [{ name: 'phone', use: { ...devices['Pixel 7'], viewport: { width: 412, height: 880 }, deviceScaleFactor: 2.5, colorScheme: 'dark' } }]
});
