import { defineConfig, devices } from '@playwright/test';

export default defineConfig({
	testDir: 'tests',
	timeout: 20_000,
	forbidOnly: !!process.env.CI,
	// A missing button should not use up the whole test.
	use: { actionTimeout: 8000 },
	projects: [
		{ name: 'phone', use: { ...devices['Pixel 7'] } },
		{ name: 'desktop', use: { ...devices['Desktop Chrome'] } }
	]
});
