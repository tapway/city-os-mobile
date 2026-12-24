/**
 * The bottom bar fits every phone width, including the Operator's five items
 * (Work, Map, +, Alerts, Profile). The API is stubbed: no live data is touched.
 */
import { test, expect, type Page, type Route } from '@playwright/test';

const APP = process.env.E2E_BASE_URL ?? 'http://localhost:5173';
const json = (route: Route, body: unknown) =>
  route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });

async function stub(page: Page, roles: string[]) {
  await page.route('**/auth/refresh', (r) => json(r, { access_token: 'test-token', expires_in: 300 }));
  await page.route('**/auth/me', (r) => json(r, { sub: 'u-1', username: 'officer1', name: 'Officer One', roles }));
  await page.route('**/api/v1/push/public-key', (r) => json(r, { public_key: '', enabled: false }));
  await page.route('**/api/v1/notifications?*', (r) => json(r, { items: [], unread_count: 0 }));
  await page.route('**/api/v1/events?*', (r) => json(r, { items: [], total: 0, limit: 50, offset: 0 }));
}

for (const width of [320, 360, 393, 412]) {
  test(`the Operator's bottom bar fits a ${width} px phone`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await stub(page, ['intake_officer']);
    await page.goto(APP + '/tickets');
    await expect(page.getByTestId('dock-plus')).toBeVisible();
    await page.locator('.page-in').evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));

    const items = page.locator('.dock a, .dock-plus');
    await expect(items).toHaveCount(5);
    const boxes = await items.evaluateAll((els) => els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect));
    for (const b of boxes) {
      expect(b.left).toBeGreaterThanOrEqual(0);
      expect(b.right).toBeLessThanOrEqual(width);
    }
    // The + stays in the middle of the bar.
    const plus = boxes[2]!;
    expect(Math.abs(plus.left + plus.width / 2 - width / 2)).toBeLessThan(2);
    await expect(page.getByText('Profile', { exact: true })).toBeInViewport({ ratio: 1 });
  });
}

const settle = (page: Page) =>
  page.locator('.page-in').evaluate((e) => Promise.all(e.getAnimations().map((a) => a.finished)));

for (const width of [320, 412]) {
  test(`the tab highlight is the same size on every tab at ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 });
    await stub(page, ['intake_officer']);
    await page.route('**/api/v1/me/**', (r) => json(r, {}));
    await page.goto(APP + '/tickets');
    await expect(page.getByTestId('dock-plus')).toBeVisible();
    const widths = new Set<number>();
    for (const label of ['Work', 'Map', 'Alerts', 'Profile']) {
      await page.locator('.dock a').filter({ hasText: label }).click();
      await settle(page);
      const pill = page.locator('.dock a[aria-current="page"] .k-tabbar-link-icon');
      widths.add(Math.round((await pill.boundingBox())!.width));
    }
    expect([...widths]).toHaveLength(1);
  });
}

test('the report slides up from the bottom, and Cancel returns to the tab you came from', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await stub(page, ['intake_officer']);
  await page.route('**/api/v1/incident-types*', (r) => json(r, []));
  await page.goto(APP + '/map');
  await expect(page.getByTestId('dock-plus')).toBeVisible();
  await page.getByTestId('dock-plus').click();
  await expect(page).toHaveURL(/\/create-ticket$/);
  await expect(page.locator('.page-in.page-up')).toHaveCount(1);
  await page.getByRole('button', { name: 'Cancel' }).click();
  await expect(page).toHaveURL(/\/map$/);
});

test('a half-written report survives a tab switch and a reload, until Discard', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await stub(page, ['intake_officer']);
  await page.route('**/api/v1/incident-types*', (r) => json(r, []));
  await page.goto(APP + '/tickets');
  await page.getByTestId('dock-plus').click();
  await page.locator('#incident-title').fill('Fallen tree on Jalan Ampang');
  await page.locator('.dock a').filter({ hasText: 'Map' }).click();
  await expect(page).toHaveURL(/\/map$/);

  await page.getByTestId('dock-plus').click();
  await expect(page.locator('#incident-title')).toHaveValue('Fallen tree on Jalan Ampang');
  await expect(page.getByTestId('draft-restored')).toBeVisible();

  await page.reload();
  await expect(page.locator('#incident-title')).toHaveValue('Fallen tree on Jalan Ampang');

  await page.getByTestId('draft-discard').click();
  await expect(page.locator('#incident-title')).toHaveValue('');
  await expect(page.getByTestId('draft-restored')).toHaveCount(0);
  await page.reload();
  await expect(page.locator('#incident-title')).toHaveValue('');
});
