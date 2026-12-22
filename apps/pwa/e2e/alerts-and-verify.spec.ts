/**
 * Alerts read per officer, and the Operator's verify swipe (tapway/city-os-mobile#39).
 *
 * The API is stubbed: no live tickets are touched, so confirm and void are only
 * ever recorded, never sent to City Help.
 */
import { test, expect, type Locator, type Page, type Route } from '@playwright/test';

const APP = process.env.E2E_BASE_URL ?? 'http://localhost:5173';

const json = (route: Route, body: unknown, status = 200) =>
  route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(body) });

const PNG = Buffer.from(
  '89504e470d0a1a0a0000000d4948445200000001000000010806000000' +
    '1f15c4890000000a49444154789c63000100000500010d0a2db4' +
    '0000000049454e44ae426082',
  'hex',
);

async function stubSession(page: Page, roles: string[]) {
  await page.route('**/auth/refresh', (r) => json(r, { access_token: 'test-token', expires_in: 300 }));
  await page.route('**/auth/me', (r) => json(r, { sub: 'u-1', username: 'officer1', name: 'Officer One', roles }));
  await page.route('**/api/v1/push/public-key', (r) => json(r, { public_key: '', enabled: false }));
}

const now = new Date().toISOString();
// Team alerts: one already read on City Help by a colleague, which must still count for this officer.
const ALERTS = [
  { id: 11, kind: 'assigned', ticket_uid: 'CH-2026-00011', title_en: 'Ticket assigned to your department', title_bm: null, body_en: null, body_bm: null, created_at: now, read_at: null },
  { id: 10, kind: 'sla_breached', ticket_uid: 'CH-2026-00010', title_en: 'SLA breached', title_bm: null, body_en: null, body_bm: null, created_at: now, read_at: now },
  { id: 9, kind: 'approval_approved', ticket_uid: 'CH-2026-00009', title_en: 'Approved', title_bm: null, body_en: null, body_bm: null, created_at: now, read_at: null },
];

async function stubAlerts(page: Page) {
  await page.route('**/api/v1/notifications?*', (r) => json(r, { items: ALERTS, unread_count: 2 }));
  await page.route('**/api/v1/notifications/*/read', (r) => json(r, { ...ALERTS[0], read_at: now }));
  await page.route('**/api/v1/notifications/read-all', (r) => json(r, { updated: 2 }));
}

const VERIFY_TICKET = {
  id: 1, ticket_uid: 'CH-2026-00101', title: 'Illegal dumping detected', status: 'OPEN', lane: null, source: 'AI',
  department_id: null, incident_type_id: null, lat: null, lng: null, location_desc: 'Jalan Tun Razak',
  created_at: now, updated_at: now, assigned_to: null, sla_deadline: null, sla_breached: false,
  workflow_state: 'intake', image_urls: ['/storage/detections/101.png'],
};

async function stubVerifyInbox(page: Page, items = [VERIFY_TICKET]) {
  await page.route('**/api/v1/events?*', (r) => json(r, { items, total: items.length, limit: 50, offset: 0 }));
  await page.route('**/storage/detections/101.png', (r) => r.fulfill({ status: 200, contentType: 'image/png', body: PNG }));
  await page.route('**/api/v1/notifications?*', (r) => json(r, { items: [], unread_count: 0 }));
  const actions: string[] = [];
  await page.route('**/api/v1/events/*/actions/*', (r) => {
    actions.push(`${r.request().method()} ${new URL(r.request().url()).pathname}`);
    return json(r, { ...VERIFY_TICKET, status: 'VERIFIED' });
  });
  return actions;
}

async function swipe(page: Page, row: Locator, dir: 'left' | 'right') {
  const box = (await row.boundingBox())!;
  const y = box.y + box.height / 2;
  const from = dir === 'left' ? box.x + box.width * 0.8 : box.x + box.width * 0.2;
  const to = dir === 'left' ? from - box.width * 0.5 : from + box.width * 0.5;
  await page.mouse.move(from, y);
  await page.mouse.down();
  await page.mouse.move(to, y, { steps: 8 });
  await page.mouse.up();
}

test('badge counts this officer\'s unread action alerts, and reads stay read', async ({ page }) => {
  await stubSession(page, ['handling_staff']);
  await stubAlerts(page);
  await page.route('**/api/v1/events?*', (r) => json(r, { items: [], total: 0, limit: 50, offset: 0 }));

  await page.goto(APP + '/tickets');
  await expect(page.getByTestId('alerts-bell-count')).toHaveText('2');

  await page.goto(APP + '/notifications');
  await expect(page.getByTestId('alerts-section-today')).toBeVisible();
  await expect(page.locator('[data-action="true"]')).toHaveCount(2);

  // Opening an alert reads it for this officer, on this phone.
  await page.getByText('Ticket assigned to your department').click();
  await expect(page).toHaveURL(/\/tickets\/CH-2026-00011$/);
  await page.goto(APP + '/notifications');
  await expect(page.getByTestId('alerts-bell-count')).toHaveText('1');

  await page.getByTestId('alerts-mark-all').click();
  await expect(page.getByTestId('alerts-bell-count')).toHaveCount(0);
  await page.goto(APP + '/tickets');
  await page.goto(APP + '/notifications');
  await expect(page.getByTestId('alerts-bell-count')).toHaveCount(0);
});

test('swiping an alert left reads it, right makes it unread again', async ({ page }) => {
  await stubSession(page, ['handling_staff']);
  await stubAlerts(page);
  await page.goto(APP + '/notifications');
  const row = page.getByTestId('swipe-row').filter({ hasText: 'SLA breached' });
  await expect(row.getByTestId('notification-unread-dot')).toHaveCount(1);
  await swipe(page, row, 'left');
  await expect(row.getByTestId('notification-unread-dot')).toHaveCount(0);
  await swipe(page, row, 'right');
  await expect(row.getByTestId('notification-unread-dot')).toHaveCount(1);
});

test('operator swipes right to confirm: Undo shows, then one confirm is sent', async ({ page }) => {
  await stubSession(page, ['intake_officer']);
  const actions = await stubVerifyInbox(page);
  await page.goto(APP + '/tickets');
  const row = page.getByTestId('verify-row');
  await expect(row.getByRole('img', { name: 'What the camera detected' })).toBeVisible();

  await swipe(page, row, 'right');
  await expect(page.getByTestId('verify-undo')).toBeVisible();
  await expect(page.getByTestId('verify-undo-ring')).toBeVisible();
  await expect(page.getByTestId('verify-row')).toHaveCount(0);
  expect(actions).toEqual([]);
  await expect.poll(() => actions, { timeout: 8000 }).toEqual(['POST /api/v1/events/CH-2026-00101/actions/confirm']);
});

test('operator swipes left then Undo: nothing is sent and the row returns', async ({ page }) => {
  await stubSession(page, ['intake_officer']);
  const actions = await stubVerifyInbox(page);
  await page.goto(APP + '/tickets');
  const row = page.getByTestId('verify-row');
  await expect(row).toBeVisible();

  await swipe(page, row, 'left');
  await page.getByTestId('verify-undo').click();
  await expect(page.getByTestId('verify-row')).toBeVisible();
  await page.waitForTimeout(6000);
  expect(actions).toEqual([]);
});

test('Undo after two quick swipes brings both rows back and sends nothing', async ({ page }) => {
  await stubSession(page, ['intake_officer']);
  const second = { ...VERIFY_TICKET, id: 2, ticket_uid: 'CH-2026-00102', title: 'Fallen tree detected' };
  const actions = await stubVerifyInbox(page, [VERIFY_TICKET, second]);
  await page.goto(APP + '/tickets');
  await expect(page.getByTestId('verify-row')).toHaveCount(2);

  await swipe(page, page.getByTestId('verify-row').first(), 'right');
  await expect(page.getByTestId('verify-row')).toHaveCount(1);
  await swipe(page, page.getByTestId('verify-row').first(), 'left');
  await expect(page.getByTestId('verify-row')).toHaveCount(0);
  await page.getByTestId('verify-undo').click();
  await expect(page.getByTestId('verify-row')).toHaveCount(2);
  await page.waitForTimeout(6000);
  expect(actions).toEqual([]);
});

test('Work rows are all the same height, with the number on the status line', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await stubSession(page, ['handling_staff']);
  await page.route('**/api/v1/notifications?*', (r) => json(r, { items: [], unread_count: 0 }));
  const soon = (h: number) => new Date(Date.now() + h * 3_600_000 + 23 * 60_000).toISOString();
  const base = { ...VERIFY_TICKET, workflow_state: 'assigned', image_urls: [], assigned_to: 'A Very Long Officer Name Bin Abdullah' };
  const items = [
    { ...base, id: 1, ticket_uid: 'CH-2026-01665', title: 'AI Detection: Pothole Detection', location_desc: 'Camera: e1680aa0b1c2d3e4f5a6b7c8d9e0f1a2', sla_deadline: soon(22) },
    { ...base, id: 2, ticket_uid: 'CH-2026-01663', title: 'AI Detection: Pothole Detection', location_desc: 'Camera: TF_909_132 JALAN PUCHONG BATU 5 ARAH KUALA LUMPUR', sla_deadline: soon(21) },
    { ...base, id: 3, ticket_uid: 'CH-2026-01661', title: 'A very long reported title that would wrap onto a second line on a phone', location_desc: null, sla_deadline: soon(-2) },
    { ...base, id: 4, ticket_uid: 'CH-2026-01660', title: 'Flood', status: 'IN_PROGRESS', location_desc: null, sla_deadline: null },
  ];
  await page.route('**/api/v1/events?*', (r) => json(r, { items, total: items.length, limit: 50, offset: 0 }));

  await page.goto(APP + '/tickets');
  const rows = page.getByTestId('ticket-card');
  await expect(rows).toHaveCount(4);
  const heights = await rows.evaluateAll((els) => els.map((e) => Math.round(e.getBoundingClientRect().height)));
  expect(new Set(heights).size, `row heights ${heights.join(', ')}`).toBe(1);
  await expect(page.getByText('A Very Long Officer Name')).toHaveCount(0);

  // The number sits on the status line, at the row's right.
  for (const uid of ['CH-2026-01665', 'CH-2026-01661']) {
    const num = (await page.getByText(uid, { exact: true }).boundingBox())!;
    const chip = (await rows.filter({ hasText: uid }).locator('.chip-status').boundingBox())!;
    expect(Math.abs(num.y + num.height / 2 - (chip.y + chip.height / 2))).toBeLessThan(4);
  }
});

test('a verify row fills the screen width like any other row', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 800 });
  await stubSession(page, ['intake_officer']);
  await stubVerifyInbox(page, [{ ...VERIFY_TICKET, title: 'Illegal dumping detected beside the drain at the back lane of the night market', location_desc: null, image_urls: [], sla_deadline: new Date(Date.now() + 3_600_000).toISOString() }]);
  await page.goto(APP + '/tickets');
  const card = page.getByTestId('verify-row').getByTestId('ticket-card');
  await expect(card).toBeVisible();
  // Measure after the screen's slide-in animation, not during it.
  await page.locator('.page-in').evaluate((e) => Promise.all(e.getAnimations().map((x) => x.finished)));
  const w = (await card.boundingBox())!.width;
  expect(w).toBeGreaterThanOrEqual(340); // 360 minus the 8 px margin each side
  // Nothing pushes the page sideways, and the number stays inside the screen.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  const num = (await page.getByText(VERIFY_TICKET.ticket_uid, { exact: true }).boundingBox())!;
  expect(num.x + num.width).toBeLessThanOrEqual(352);
});

// The ticket screen offers the same verdict as buttons, for Operators who can't swipe (#40).
async function stubVerifyTicket(page: Page) {
  const sent: { path: string; body: unknown }[] = [];
  await page.route('**/api/v1/notifications?*', (r) => json(r, { items: [], unread_count: 0 }));
  await page.route('**/api/v1/events?*', (r) => json(r, { items: [VERIFY_TICKET], total: 1, limit: 50, offset: 0 }));
  await page.route(/\/api\/v1\/events\/CH-2026-00101$/, (r) =>
    json(r, { ...VERIFY_TICKET, camera_id: null, available_actions: [{ action: 'confirm' }, { action: 'void' }] }),
  );
  await page.route('**/api/tickets/*/timeline', (r) => json(r, []));
  await page.route('**/api/v1/events/*/actions/*', (r) => {
    sent.push({ path: new URL(r.request().url()).pathname, body: r.request().postDataJSON() });
    return json(r, { ...VERIFY_TICKET, workflow_state: 'voided' });
  });
  return sent;
}

test('operator voids from the ticket screen with a typed reason', async ({ page }) => {
  await stubSession(page, ['intake_officer']);
  const sent = await stubVerifyTicket(page);
  await page.goto(APP + '/tickets/CH-2026-00101?as=operator');
  await expect(page.getByTestId('ticket-action-verify')).toBeVisible();
  await page.getByTestId('ticket-action-void').click();
  await page.locator('#role-sheet-comment').fill('Duplicate of CH-2026-00100');
  await page.getByTestId('role-sheet-confirm').click();
  await expect(page.getByText('Ticket voided.')).toBeVisible();
  expect(sent).toEqual([{ path: '/api/v1/events/CH-2026-00101/actions/void', body: { fields: { reason: 'Duplicate of CH-2026-00100' } } }]);
});

test('operator confirms from the ticket screen', async ({ page }) => {
  await stubSession(page, ['intake_officer']);
  const sent = await stubVerifyTicket(page);
  await page.goto(APP + '/tickets/CH-2026-00101?as=operator');
  await page.getByTestId('ticket-action-verify').click();
  await expect(page.locator('#role-sheet-comment')).toHaveCount(0);
  await page.getByTestId('role-sheet-confirm').click();
  await expect(page.getByText('Ticket confirmed.')).toBeVisible();
  expect(sent).toEqual([{ path: '/api/v1/events/CH-2026-00101/actions/confirm', body: {} }]);
});
