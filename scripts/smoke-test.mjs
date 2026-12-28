import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const artifact = path.join(root, 'artifacts', 'StarSea-preview.html');
assert(fs.existsSync(artifact), 'Run npm run export:preview before the smoke test.');
const executablePath = process.env.STARSEA_TEST_BROWSER;
if (executablePath) assert(fs.existsSync(executablePath), 'STARSEA_TEST_BROWSER must point to a browser executable.');
const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });
const page = await browser.newPage({ viewport: { width: 1440, height: 1100 } });
page.setDefaultTimeout(15000);
const errors = [];
const remoteRequests = [];
page.on('pageerror', error => errors.push(error.message));
page.on('request', request => { if (/^https?:/.test(request.url())) remoteRequests.push(request.url()); });
const role = async value => {
  await page.getByRole('combobox', { name: '切換展示角色', exact: true }).click();
  await page.getByRole('option', { name: new RegExp(`^${value}`) }).click();
};
const enterChat = () => page.locator('.main-nav').getByRole('button', { name: /我的聊天室/ }).click();

try {
  await page.goto(pathToFileURL(artifact).href, { waitUntil: 'load' });
  await page.getByRole('button', { name: '遇見你的星光' }).click();
  const book = page.getByRole('region', { name: '會員分級方案' });
  await book.getByRole('heading', { name: '微光旅人' }).waitFor();
  await book.getByRole('button', { name: '下一個會員等級' }).click();
  await book.getByRole('heading', { name: '星月同伴' }).waitFor();
  assert.match(await book.locator('.plan-price').innerText(), /300/);
  await book.getByRole('button', { name: '加入這份日常' }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('checkbox').check();
  await dialog.getByRole('button', { name: '確認體驗訂閱' }).click();
  await dialog.getByRole('button', { name: '走進我們的聊天室' }).click();

  const fanMessage = 'Starter smoke fan message';
  await page.getByRole('textbox', { name: '回覆創作者' }).fill(fanMessage);
  await page.getByRole('button', { name: '送出示範訊息' }).click();
  await page.locator('.chat-message.own').filter({ hasText: fanMessage }).waitFor();
  assert.equal(await page.getByText('下次可以分享最近在玩的遊戲嗎？', { exact: true }).count(), 0);

  await role('創作者視角');
  await page.getByRole('heading', { name: '星野澪的日常聊天室' }).waitFor();
  await page.locator('.stream-fan').filter({ hasText: fanMessage }).waitFor();
  assert.equal(await page.getByRole('button', { name: /回覆.*的留言|送出示範個別回覆/ }).count(), 0);
  const broadcast = 'Starter smoke broadcast';
  await page.getByRole('textbox', { name: '傳送給所有會員' }).fill(broadcast);
  await page.getByRole('button', { name: '加入圖片回覆' }).click();
  await page.getByRole('menuitem', { name: '使用示範圖片' }).click();
  await page.getByRole('button', { name: '加入語音回覆' }).click();
  await page.getByRole('button', { name: '送出給所有會員' }).click();
  const sent = page.locator('.stream-own').filter({ hasText: broadcast });
  await sent.waitFor();
  assert.equal(await sent.locator('.sent-image').count(), 1);
  assert.equal(await sent.locator('.sent-voice').count(), 1);

  await page.getByRole('button', { name: '禁忌詞設定', exact: true }).click();
  await page.getByRole('textbox', { name: '新增禁忌詞' }).fill('Starter Ban');
  await page.getByRole('button', { name: '新增', exact: true }).click();
  await page.getByRole('button', { name: '移除禁忌詞Starter Ban' }).waitFor();
  await role('粉絲視角');
  await enterChat();
  await page.getByText(broadcast, { exact: true }).waitFor();
  const before = await page.locator('.chat-message.own').count();
  const blocked = 'ＳＴＡＲＴＥＲ ban';
  await page.getByRole('textbox', { name: '回覆創作者' }).fill(blocked);
  await page.getByRole('button', { name: '加入語音回覆' }).click();
  await page.getByRole('button', { name: '送出示範訊息' }).click();
  await page.getByRole('alert').filter({ hasText: '請修改後再傳送' }).waitFor();
  assert.equal(await page.locator('.chat-message.own').count(), before);
  assert.equal(await page.getByRole('textbox', { name: '回覆創作者' }).inputValue(), blocked);
  assert.equal(await page.locator('.draft-voice').count(), 1);

  await page.reload({ waitUntil: 'load' });
  assert.equal(await page.getByText(fanMessage, { exact: true }).count(), 0);
  assert.equal(await page.getByText(broadcast, { exact: true }).count(), 0);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => document.fonts.ready);
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), 'Mobile viewport must not overflow.');
  assert.deepEqual(errors, [], 'No uncaught browser errors.');
  assert.deepEqual(remoteRequests, [], 'Standalone preview must not request remote assets.');
  console.log('PASS: subscription, fan message, creator broadcast, attachments, moderation, reset, mobile layout and offline assets.');
} catch (error) {
  await page.screenshot({ path: path.join(root, 'artifacts', 'smoke-failure.png'), fullPage: true }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
