import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { checkBoard } from './board-test.mjs';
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
    const { releases,inventory } = await (await overview).json();
    assert.equal(await page.locator('.ops-artist').count(), 3);
    await page.getByRole('button', { name: /發布紀錄/ }).click();
    await page.getByText(/月費從 150 元改為 188 元/).waitFor();
    await button('開發日誌').click();
    const entries = page.locator('.ops-journal article');
    assert.equal(await entries.count(), releases.length);
    assert.ok(releases.some(entry => entry.branch === 'chore/release-workflow'));
    assert.ok(releases.some(entry => entry.branch === 'feat/identity-studio-admin'));
    assert.ok(releases.some(entry => entry.branch === 'feat/chat-media-inventory'));
    for (const [index, release] of releases.entries()) {
      const entry = entries.nth(index);
      assert.equal(await entry.locator('h2').innerText(), release.title);
      const details = [release.business, release.system, release.steps];
      assert.ok(details.every(value => value.trim().length > 0));
      assert.deepEqual(await entry.locator('.ops-impact p, .ops-check p').allTextContents(), details);
    }
    await button('功能盤點').click();
    const region = page.getByRole('region',{name:'API Demo 功能盤點'});
    const filter = name => region.getByRole('button',{name,exact:true});
    const rows = region.locator('details');
    assert.equal(await rows.count(),inventory.length);
    for (const entry of inventory) {
      assert.ok([entry.name,entry.group,entry.path,entry.check,entry.next].every(s => s.trim().length));
    }
    for (const [name,role] of [['粉絲','fan'],['藝人','creator'],['管理者','admin']]) {
      await filter(name).click();
      const count = inventory.filter(item => item.role===role).length;
      assert.ok(count > 0);
      assert.equal(await rows.count(),count);
    }
    await filter('粉絲').click();
    await region.getByLabel('功能大分類').selectOption({label:'聊天室'});
    await filter('可實測').click();
    await region.getByLabel('搜尋功能盤點').fill('錄音');
    assert.equal(await rows.count(),1);
    await rows.locator('summary').click();
    await region.getByText(/允許麥克風/).waitFor();
    const downloaded = page.waitForEvent('download');
    await filter('匯出篩選結果 CSV').click();
    const csv = await readFile(await (await downloaded).path(),'utf8');
    assert.equal(csv.split('\r\n').length,2);
    assert.match(csv,/錄音、試聽與語音回放/);
    assert.ok(!csv.includes('正式付款'));
    await filter('尚未開放').click();
    await region.getByText(/沒有符合的功能/).waitFor();
    await filter('清除篩選').click();
    await filter('僅展示').click();
    assert.equal(await rows.count(),inventory.filter(item => item.status==='demo').length);
    await filter('清除篩選').click();
    await filter('展開驗收細節').click();
    assert.equal(await region.locator('details[open]').count(),inventory.length);
    await page.setViewportSize({ width: 390, height: 844 });
    assert.ok(await region.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    await button('查看待開發項目的順序與三方影響 →').click();
    const plan = page.getByRole('region',{name:'待開發功能與建議順序'});
    await plan.getByText('聊天室檢舉與案件處理').waitFor();
    assert.equal(await plan.locator('details').count(),7);
    assert.equal(await plan.locator('.plan-hold>div').count(),6);
    assert.equal(await plan.locator('details[open] h4').count(),3);
    await plan.locator('summary').nth(1).click();
    await plan.getByText(/帳號異常時/).waitFor();
    const planDownload = page.waitForEvent('download');
    await button('匯出開發順序 CSV').click();
    const roadmap = await readFile(await (await planDownload).path(),'utf8');
    assert.equal(roadmap.split('\r\n').length,14);
    assert.match(roadmap,/暫緩","實際付款、扣款與退款/);
    assert.ok(await plan.evaluate(el => el.scrollWidth <= el.clientWidth + 1));
    console.log('PASS: admin inventory roles, search, roadmap, role impacts, deferred work, both CSVs and mobile.');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await button('營運示範').click();
    await button('訂閱與付款').click();
    await logout();
    await page.setViewportSize({width:1440,height:1100});
    await login('nagi');
    await checkBoard(page,browser,url);
    await logout();
    await login('fan');
    await page.goto(url + '#admin');
    await page.getByText('這個帳號沒有此頁的操作權限').waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS: signed-in creator publish, stale draft, reload, public price, audit, journal, mobile and fan scope.');
  } finally { await browser.close(); }
}
