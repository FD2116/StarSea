import assert from 'node:assert/strict';
import { chromium } from 'playwright';

// Only called with the throwaway accounts and isolated preview in test-preview.mjs.
export async function checkIdentity(url, passwords) {
  const browser = await chromium.launch({ executablePath: process.env.STARSEA_TEST_BROWSER });
  const context = await browser.newContext({ viewport: { width: 1440, height: 960 } });
  const page = await context.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', err => errors.push(err.message));
  const button = (name, tab = page) => tab.getByRole('button', { name, exact: true });
  const login = async name => {
    await button('登入').click();
    await page.getByLabel('帳號', { exact: true }).fill(name);
    await page.getByLabel('密碼', { exact: true }).fill(passwords[name]);
    await button('登入星海').click();
    await button('登出').waitFor();
  };
  const logout = async () => { await button('登出').click(); await button('登入').waitFor(); };
  const fee = '第1級會員月費';
  try {
    await page.goto(url);
    await login('mio');
    await page.getByLabel(fee).waitFor();
    assert.equal(await page.getByLabel(fee).inputValue(), '150');
    const stale = await page.context().newPage();
    await stale.goto(url + '#studio');
    await stale.getByLabel(fee).fill('212');
    await page.getByLabel(fee).fill('188');
    await page.getByLabel('公開標題').fill('今天也一起聽歌');
    await page.getByLabel('自我介紹').fill('從星海和你分享音樂。');
    await button('儲存並發布').click();
    await page.getByText(/已儲存到資料庫/).waitFor();
    await button('儲存並發布', stale).click();
    await stale.getByText(/其他分頁已更新資料/).waitFor({ timeout: 10000 });
    assert.equal(await stale.getByLabel(fee).inputValue(), '212');
    await stale.close();
    await page.reload();
    assert.equal(await page.getByLabel(fee).inputValue(), '188');
    await button('預覽藝人頁').click();
    assert.match(await page.locator('.plan-price').innerText(), /188/);
    assert.match(await page.locator('.about-creator').innerText(), /從星海和你分享音樂/);
    const visitor = await browser.newPage();
    await visitor.goto(url);
    await visitor.locator('.creator-card').first().click();
    assert.match(await visitor.locator('.plan-price').innerText(), /188/);
    await visitor.close();
    await logout();
    const overview = page.waitForResponse(r => r.url().endsWith('/v1/admin/overview') && r.ok());
    await login('admin');
    await page.getByRole('heading', { name: '平台管理中心' }).waitFor();
    const { releases } = await (await overview).json();
    assert.equal(await page.locator('.ops-artist').count(), 3);
    await page.getByRole('button', { name: /發布紀錄/ }).click();
    await page.getByText(/月費從 150 元改為 188 元/).waitFor();
    await button('開發日誌').click();
    const entries = page.locator('.ops-journal article');
    assert.equal(await entries.count(), releases.length);
    assert.ok(releases.some(entry => entry.branch === 'chore/release-workflow'));
    assert.ok(releases.some(entry => entry.branch === 'feat/identity-studio-admin'));
    for (const [index, release] of releases.entries()) {
      const entry = entries.nth(index);
      assert.equal(await entry.locator('h2').innerText(), release.title);
      const details = [release.business, release.system, release.steps];
      assert.ok(details.every(value => value.trim().length > 0));
      assert.deepEqual(await entry.locator('.ops-impact p, .ops-check p').allTextContents(), details);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await button('營運示範').click();
    await button('訂閱與付款').click();
    await logout();
    await login('fan');
    await page.goto(url + '#admin');
    await page.getByText('這個帳號沒有此頁的操作權限').waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS: signed-in creator publish, stale draft, reload, public price, audit, journal, mobile and fan scope.');
  } finally { await browser.close(); }
}
