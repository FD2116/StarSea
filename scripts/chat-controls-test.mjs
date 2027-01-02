import assert from 'node:assert/strict';

export async function checkControls(a,b,creator,send) {
  const button = (page,name) => page.getByRole('button',{name,exact:true});
  const message = (page,text) => page.locator('.live-feed article').filter({hasText:text});
  const menu = async (page,text) => {
    await button(message(page,text),'訊息操作').click();
    const dialog = page.getByRole('dialog',{name:'管理訊息'});
    await dialog.waitFor();
    return dialog;
  };
  const remove = async (page,text,recall=false) => {
    const dialog = await menu(page,text);
    await button(dialog,recall?'收回訊息':'只為我刪除').click();
    await button(dialog,recall?'確認收回':'確認刪除').click();
    await dialog.waitFor({state:'hidden'});
    await message(page,text).waitFor({state:'hidden'});
  };
  await a.setViewportSize({width:390,height:844});
  // Intercept writes within this browser tab so the user's clipboard is untouched.
  await a.evaluate(() => {
    Object.defineProperty(navigator,'clipboard',{value:{
      writeText:async text => {window.copied=text;},
      write:async ([item]) => {window.pictureSize=(await item.getType('image/png')).size;},
    }});
  });
  const broadcast = '圖片和語音廣播';
  const pic = await menu(a,broadcast);
  assert.equal(await button(pic,'收回訊息').count(),0);
  if (process.env.STARSEA_TEST_SCREENSHOTS==='1') await a.screenshot({path:'artifacts/StarSea-message-options.png'});
  await button(pic,'複製圖片').click();
  await pic.waitFor({state:'hidden'});
  assert.ok(await a.evaluate(() => window.pictureSize>0));
  const download = a.waitForEvent('download');
  await (await menu(a,broadcast)).getByRole('link',{name:'下載語音'}).click();
  assert.match((await download).suggestedFilename(),/\.wav$/);
  const text='測試收藏及收回';
  await send(a,text);
  await message(creator,text).waitFor();
  const first=await menu(a,text);
  await button(first,'複製文字').click();
  await first.waitFor({state:'hidden'});
  assert.equal(await a.evaluate(() => window.copied),text);
  await button(await menu(a,text),'收藏訊息').click();
  await message(a,text).locator('.live-meta>.lucide-bookmark').waitFor();
  await a.reload();
  await a.locator('.live-ok').waitFor();
  await button(a,'只看收藏').click();
  await message(a,text).waitFor();
  assert.equal(await a.locator('.live-feed article').count(),1);
  await button(await menu(a,text),'取消收藏').click();
  await message(a,text).waitFor({state:'hidden'});
  await button(a,'只看收藏').click();
  await remove(a,text,true);
  await creator.getByText('對方已收回訊息').waitFor();
  assert.equal(await message(b,text).count(),0);
  const all='只有我刪除的廣播';
  await send(creator,all,true);
  await message(b,all).waitFor();
  await remove(a,all);
  await a.reload();
  await a.locator('.live-ok').waitFor();
  assert.equal(await message(a,all).count(),0);
  assert.equal(await message(b,all).count(),1);
  await remove(creator,all,true);
  await b.getByText('對方已收回訊息').waitFor();
  assert.equal(await message(b,all).count(),0);

  await button(creator,'經營設定').first().click();
  await button(creator,'會員分級').click();
  const feature = name => creator.getByRole('switch',{name});
  const level1 = feature('第1級允許粉絲傳送語音');
  const level3 = feature('第3級允許粉絲傳送圖片');
  await level1.click();
  await level3.click();
  await button(creator,'儲存並發布').click();
  await creator.getByText(/已儲存到資料庫/).waitFor();
  await a.locator('button[aria-label="開始錄音"]:disabled').waitFor();
  await b.locator('button[aria-label="加入圖片"]:disabled').waitFor();
  assert.ok(await button(a,'加入圖片').isEnabled());
  assert.ok(await button(b,'開始錄音').isEnabled());
  await a.locator('.chat-grant').getByText('可傳文字、圖片',{exact:true}).waitFor();
  await b.locator('.chat-grant').getByText('可傳文字、語音',{exact:true}).waitFor();
  await creator.reload();
  await level1.waitFor();
  assert.equal(await level1.getAttribute('aria-checked'),'false');
  assert.equal(await level3.getAttribute('aria-checked'),'false');
  if (process.env.STARSEA_TEST_SCREENSHOTS==='1') {
    await creator.locator('.tier-editor-list').scrollIntoViewIfNeeded();
    await creator.locator('.tier-editor-list').screenshot({path:'artifacts/StarSea-tier-permissions.png'});
  }
  await button(creator,'日常聊天室').first().click();
  await creator.locator('.live-ok').waitFor();
  assert.ok(await button(creator,'開始錄音').isEnabled());
  assert.ok(await button(creator,'加入圖片').isEnabled());
  await send(a,'還可傳文字');
  await message(creator,'還可傳文字').waitFor();
  console.log('PASS: copy payloads, download, favorites, personal hide, live recall and tier switches across three browsers.');
}
