import { expect, test } from '@playwright/test';

for (const width of [390, 1440]) {
  test(`project homepage opens the compiler at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    await expect(page.getByRole('heading', { name: 'Code meets intent.' })).toBeVisible();
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await page.getByRole('link', { name: 'Open workbench' }).click();
    await expect(page).toHaveURL(/\/workbench$/);
    await expect(page.getByRole('button', { name: 'Analyze', exact: true })).toBeVisible();
  });
}
