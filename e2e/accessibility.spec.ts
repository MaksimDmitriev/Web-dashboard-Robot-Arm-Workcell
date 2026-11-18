import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// axe-core is the engine behind the accessibility checks in Chrome DevTools and Lighthouse.
// It checks WCAG 2.2 A and AA rules plus axe's best practices on every page, size and theme.
const sizes = [
  { name: 'phone', width: 390, height: 844 },
  { name: 'tablet', width: 1024, height: 900 },
  { name: 'desktop', width: 1440, height: 960 },
];
const themes = ['light', 'dark'] as const;
const pages = [
  { name: 'command history', button: 'Command history', heading: 'Recent commands' },
  { name: 'crashes', button: 'Crashes', heading: 'Recent crashes' },
];

test('Refresh keeps keyboard focus while it loads', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('table')).toBeVisible();
  // Hold API responses so the loading state lasts long enough to check.
  await page.route('**/api/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 500));
    await route.continue();
  });
  const refresh = page.getByRole('button', { name: 'Refresh' });
  await refresh.focus();
  await page.keyboard.press('Enter');

  await expect(page.getByText('Loading reports…')).toBeVisible();
  await expect(refresh).toBeFocused();
  await expect(page.getByRole('table')).toBeVisible();
  await expect(refresh).toBeFocused();
});

for (const size of sizes) {
  for (const colorScheme of themes) {
    test.describe(`accessibility: ${size.name} ${size.width}px, ${colorScheme}`, () => {
      test.use({ viewport: { width: size.width, height: size.height }, colorScheme });

      for (const target of pages) {
        test(target.name, async ({ page }) => {
          await page.goto('/');
          await page.getByRole('button', { name: target.button }).click();
          await expect(page.getByRole('heading', { name: target.heading })).toBeVisible();

          const results = await new AxeBuilder({ page })
            .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
            .analyze();
          const summary = results.violations.map((v) => `${v.id} (${v.impact}): ${v.help}, ${v.nodes.length}× e.g. ${v.nodes[0].target.join(' ')}`);
          expect(summary).toEqual([]);
        });
      }
    });
  }
}
