import { expect, test } from '@playwright/test';

// The three Figma frame sizes, each in both themes.
const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 1024, height: 900 },
  { name: 'desktop', width: 1440, height: 960 },
];
const themes = ['light', 'dark'] as const;

for (const size of sizes) {
  for (const colorScheme of themes) {
    test.describe(`${size.name} ${size.width}px, ${colorScheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme });

      test('command history', async ({ page }) => {
        await page.goto('/');
        await expect(page.getByRole('heading', { name: 'Recent commands' })).toBeVisible();
        await expect(page.getByRole('table')).toBeVisible();
        await expect(page).toHaveScreenshot(`commands-${size.name}-${colorScheme}.png`, { fullPage: true });
      });

      test('crashes', async ({ page }) => {
        await page.goto('/');
        await page.getByRole('button', { name: 'Crashes' }).click();
        await expect(page.getByRole('heading', { name: 'Recent crashes' })).toBeVisible();
        // The first line of the newest crash in prisma/test-seed.json.
        await expect(page.getByText('java.net.SocketTimeoutException: Robot connection timed out')).toBeVisible();
        await expect(page).toHaveScreenshot(`crashes-${size.name}-${colorScheme}.png`, { fullPage: true });
      });
    });
  }
}
