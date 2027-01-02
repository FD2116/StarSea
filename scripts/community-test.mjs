import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { checkMedia } from './media-test.mjs';
import { checkControls } from './chat-controls-test.mjs';

// Separate cookie jars. Only use the temporary preview database and its disposable accounts.
export async function checkCommunity(url, passwords, owner) {
  const browser = await chromium.launch({
    executablePath: process.env.STARSEA_TEST_BROWSER, args:['--use-fake-device-for-media-stream'],
  });
  const errors = [];
  const button = (page, name) => page.getByRole('button', { name, exact: typeof name === 'string' });
  const login = async name => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    await page.context().grantPermissions(['microphone'], {origin:url});
    page.setDefaultTimeout(12000);
    page.on('pageerror', err => errors.push(err.message));
    await page.goto(url);
    await button(page,'登入').click();
    await page.getByLabel('帳號', { exact:true }).fill(name);
    await page.getByLabel('密碼', { exact:true }).fill(passwords[name]);
    await button(page,'登入星海').click();
    await button(page,'登出').waitFor();
    if (name === 'mio') await button(page,'日常聊天室').click();
    if (name !== 'admin') await page.locator('.live-ok').waitFor();
    return page;
  };
  const send = async (page, text, owner = false) => {
    await page.getByLabel(owner?'傳送給所有會員':'回覆創作者', { exact:true }).fill(text);
    await button(page,owner?'送出給所有會員':'送出留言').click();
  };
  const message = (page,text) => page.locator('.live-feed').getByText(text,{ exact:true });
  const delivered = (page,text) => message(page,text).waitFor({ timeout:6000 });
  const narrow = async page => {
    await page.setViewportSize({ width:390, height:844 });
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    for (const el of await page.locator('.live-head,.live-task,.club,.club-grid,.live-compose').all()) {
      if (await el.isVisible()) assert.ok(await el.evaluate(node => node.scrollWidth <= node.clientWidth+1));
    }
  };

  try {
    const [a,b] = await Promise.all([login('fan'),login('fan2')]);
    const creator = await login('mio');
    await narrow(b);
    await send(a,'髒話示範');
    await a.getByText(/這則訊息包含聊天室限制的詞語/).waitFor();
    await send(a,'甲的心情 🌊');
    await delivered(creator,'甲的心情 🌊');
    await send(b,'乙的願望');
    await delivered(creator,'乙的願望');
    await send(creator,'給全體的晚安',true);
    await Promise.all([a,b].map(page => delivered(page,'給全體的晚安')));
    assert.equal(await message(a,'乙的願望').count(),0);
    assert.equal(await message(b,'甲的心情 🌊').count(),0);
    // Break one EventSource handshake. A broadcast during the outage must be recovered.
    const failed = a.waitForResponse(r => r.url().endsWith('/events') && r.status() === 503);
    await a.route('**/events', route => route.fulfill({status:503, body:'offline'}), {times:1});
    await a.reload();
    await failed;
    await send(creator,'重新連線後也要收到',true);
    await a.locator('.live-ok').waitFor({timeout:16000});
    await delivered(a,'重新連線後也要收到');
    await delivered(a,'甲的心情 🌊');
    await delivered(a,'給全體的晚安');
    assert.equal(await message(a,'乙的願望').count(),0);
    await button(a,/任務與兌換.*20 點/).click();
    await button(a,'簽到').click();
    await button(a,'今日已簽到').waitFor();
    await button(a,'兌換親簽拍立得').click();
    await button(a,'確認扣 30 點').click();
    await a.locator('.club-row code').waitFor();
    assert.match(await a.locator('.club-balance').innerText(),/\b0 點/);
    await button(b,/任務與兌換.*20 點/).click();
    await b.getByText(/剩 9 \/ 10 份/).waitFor();
    assert.equal(await b.locator('.club-row code').count(),0);
    await narrow(b);
    await button(creator,'活動與核銷').click();
    await button(creator,'核銷').click();
    await button(creator,'確認已領取').click();
    await a.getByText(/已核銷/).waitFor({timeout:6000});
    await narrow(a);
    await b.getByRole('navigation',{ name:'切換聊天室' }).getByRole('button',{ name:/森野凪/ }).click();
    await b.getByText('凪的遊戲同樂夜').waitFor();
    assert.match(await b.locator('.club-balance').innerText(),/\b0 點/);
    await button(b,'回到聊天室').click();
    assert.equal(await b.locator('.live-feed article').count(),0);
    const admin = await login('admin');
    const overview = admin.waitForResponse(r => r.url().endsWith('/v1/admin/overview') && r.ok());
    await button(admin,'活動數據').click();
    const stats = await (await overview).json();
    assert.ok(!JSON.stringify(stats).includes('甲的心情'));
    assert.ok(stats.releases.some(r => r.branch === 'feat/live-chat-rewards'));
    const mio = stats.community.find(r => r.name === '星野澪');
    assert.deepEqual([mio.messages,mio.participants,mio.credits,mio.claimed,mio.pending],[2,2,50,1,0]);
    await admin.getByText('發放 50 點').waitFor();
    await narrow(admin);
    await narrow(creator);
    await button(creator,'結束活動').click();
    await button(creator,'確認結束').click();
    await a.getByText('目前沒有進行中的活動').waitFor({timeout:6000});
    await creator.getByLabel('活動名稱').fill('星星見面會');
    await button(creator,'發布活動').click();
    await a.getByText('星星見面會').waitFor({timeout:6000});
    await a.getByText(/已核銷/).waitFor();
    await button(a,'回到聊天室').click();
    await delivered(a,'甲的心情 🌊');
    const mediaURLs = await checkMedia(a,b,creator,admin);
    await checkControls(a,b,creator,send);
    // A stream event cannot bypass the next authenticated read, even for an open tab.
    await owner.query(`UPDATE community.passes SET enabled=false
      WHERE fan_id=(SELECT id FROM identity.accounts WHERE username='fan')
        AND creator_id=(SELECT id FROM catalog.creators WHERE slug='mio')`);
    await send(creator,'撤銷後的廣播',true);
    await delivered(creator,'撤銷後的廣播');
    await a.getByRole('alert').waitFor({timeout:6000});
    assert.equal(await a.locator('.live-feed').count(),0);
    assert.equal(await a.getByLabel('回覆創作者').count(),0);
    for (const url of mediaURLs) assert.equal((await a.request.get(url)).status(),403);
    assert.deepEqual(errors,[]);
    console.log('PASS: private fan chat, live broadcast, reconnect, revocation, moderation, tasks, redemption, fulfillment, campaigns, admin totals and mobile.');
  } finally { await browser.close(); }
}
