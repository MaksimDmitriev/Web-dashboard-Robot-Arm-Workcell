import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

// The switch overrides the operating system theme, so start from each system theme and flip it.
const cases = [
  { system: 'light', chosen: 'dark', background: 'rgb(15, 20, 25)' },
  { system: 'dark', chosen: 'light', background: 'rgb(248, 250, 252)' },
] as const;

for (const { system, chosen, background } of cases) {
  test.describe(`theme switch on a ${system} system`, () => {
    test.use({ colorScheme: system });

    test(`switches to ${chosen} and keeps it after a reload`, async ({ page }) => {
      await page.goto('/');
      await expect(page.getByRole('table')).toBeVisible();
      const toggle = page.getByRole('button', { name: 'Dark theme' });
      await expect(toggle).toHaveAttribute('aria-pressed', String(system === 'dark'));

      await toggle.click();
      await expect(toggle).toHaveAttribute('aria-pressed', String(chosen === 'dark'));
      await expect(page.locator('html')).toHaveAttribute('data-theme', chosen);
      await expect(page.locator('html')).toHaveCSS('background-color', background);

      await page.reload();
      await expect(page.getByRole('table')).toBeVisible();
      await expect(page.locator('html')).toHaveAttribute('data-theme', chosen);
      await expect(page.locator('html')).toHaveCSS('background-color', background);
    });

    test(`${chosen} theme passes the accessibility checks`, async ({ page }) => {
      await page.goto('/');
      await expect(page.getByRole('table')).toBeVisible();
      await page.getByRole('button', { name: 'Dark theme' }).click();
      await expect(page.locator('html')).toHaveAttribute('data-theme', chosen);

      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'])
        .analyze();
      expect(results.violations.map((v) => `${v.id}: ${v.help}`)).toEqual([]);
    });
  });
}
