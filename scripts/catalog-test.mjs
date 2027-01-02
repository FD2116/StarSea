import assert from 'node:assert/strict';
import { chromium } from 'playwright';

const url = process.env.STARSEA_TEST_URL || 'http://127.0.0.1:5173/';
const executablePath = process.env.STARSEA_TEST_BROWSER;
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const page = await browser.newPage({ viewport: { width: 1440, height: 960 } });
page.setDefaultTimeout(10000);
const errors = [];
page.on('pageerror', error => errors.push(error.message));
const catalogRoute = '**/v1/creators?*';
const cards = page.locator('.creator-card');
const go = hash => page.evaluate(value => { location.hash = value; }, hash);

try {
  // A cold Vite start may need to optimize dependencies before React can request the catalog.
  const [response] = await Promise.all([
    page.waitForResponse(r => r.url().includes('/v1/creators?') && r.ok(), { timeout: 60000 }),
    page.goto(url, { timeout: 60000 }),
  ]);
  const data = await response.json();
  assert.equal(data.total, 3);
  await cards.first().waitFor();
  assert.equal(await cards.count(), 3);
  assert.match(await page.locator('.demo-badge').innerText(), /API/);
  for (const [i, { name, plans, intro }] of data.items.entries()) {
    const card = cards.nth(i);
    assert.ok((await card.innerText()).includes(name));
    await card.click();
    const book = page.getByRole('region', { name: '會員分級方案' });
    await book.waitFor();
    if (intro) assert.ok((await page.locator('.about-creator').textContent()).includes(intro));
    else assert.equal(await page.locator('.about-creator').count(),0);
    for (const [j, plan] of plans.entries()) {
      if (j) await book.getByRole('button', { name: '下一個會員等級' }).click();
      assert.equal(await book.locator('h3').innerText(), plan.name);
      assert.ok((await book.locator('.plan-price').innerText()).replaceAll(',', '').includes(String(plan.amountTwd)));
      assert.ok((await book.innerText()).includes(plan.description));
      assert.deepEqual(await book.locator('li').allTextContents(), plan.benefits);
    }
    await page.getByRole('button', { name: '回到探索' }).click();
    await cards.first().waitFor();
  }

  await go('studio');
  await page.getByText('請先登入', { exact: true }).waitFor();
  assert.equal(await page.locator('.studio-page').count(), 0);
  await go('admin');
  await page.locator('.page-admin').getByText('請先登入', { exact: true }).waitFor();
  assert.equal(await page.locator('.admin-page').count(), 0);
  await go('discover');
  await cards.first().waitFor();
  console.log('PASS: browser rendered 3 profiles and', data.items.flatMap(item => item.plans).length, 'public plans.');

  // Simulate connection problems separately from the real API checks above.
  await page.route(catalogRoute, route => route.fulfill({ status: 503, json: {} }));
  await page.reload();
  await page.getByRole('alert').waitFor();
  assert.equal(await cards.count(), 0);
  await page.unroute(catalogRoute);
  await page.getByRole('button', { name: '重新嘗試' }).click();
  await cards.first().waitFor();

  const extra = { ...data.items[0], slug: 'new-artist', name: '新增藝人', nameEn: 'Guest',
    id: '77777777-0000-4000-8000-000000000777', plans: [], startingPriceTwd: null };
  const custom = { items: [extra], total: 1, nextCursor: null };
  await page.route(catalogRoute, route => route.fulfill({ json: custom }));
  await page.reload();
  await cards.first().waitFor();
  assert.equal(await cards.count(), 1);
  await cards.first().click();
  await page.getByText('這位藝人目前暫停新訂閱。').waitFor();
  await go('rankings');
  await page.getByText('目前尚無熱度資料。').waitFor();
  await page.unroute(catalogRoute);
  await page.route(catalogRoute, route => route.fulfill({ json: { items: [], nextCursor: null, total: 0 } }));
  await page.reload();
  await page.getByText('目前還沒有公開的創作者').waitFor();
  await page.unroute(catalogRoute);

  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto(url);
  await page.reload();
  await cards.first().waitFor();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  assert.deepEqual(errors, []);
  console.log('PASS: studio, admin, API outage/retry, single artist without plans, empty list, mobile.');
} finally {
  await browser.close();
}
