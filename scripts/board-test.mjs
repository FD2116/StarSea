import assert from 'node:assert/strict';
import sharp from 'sharp';

export async function checkBoard(page,browser,url) {
  const button = name => page.getByRole('button',{name,exact:true});
  const block = i => button('編輯第'+i+'個模組');
  const board = page.locator('.board-canvas');
  const label = name => page.getByLabel(name,{exact:true});
  const capture = async (locator,name) => {
    if(process.env.STARSEA_TEST_SCREENSHOTS==='1') await locator.screenshot({
      path:'artifacts/StarSea-'+name+'.png',style:'.topbar,.mobile-nav{visibility:hidden!important}',
    });
  };
  await button('藝人拼貼板').click();
  await label('藝人名稱').fill('森野凪・夜間電台');
  await label('公開標題').fill('每週五，在這裡交換一首歌。');
  await label('自我介紹').fill('嗨，我是凪。喜歡在深夜唱歌，也會讀你們寄來的故事。');
  // Use only the center artist of the existing three-column test sprite.
  const fixture = sharp('public/assets/creators.png');
  const {width,height} = await fixture.metadata();
  const size = Math.floor(width/3);
  const avatar = await fixture.extract({left:size,top:Math.floor((height-size)*0.28),width:size,height:size}).png().toBuffer();
  await label('選擇藝人頭像').setInputFiles({name:'test.png',mimeType:'image/png',buffer:avatar});
  await button('還原預設頭像').waitFor();
  await button('加入近期直播').dragTo(board.locator('.board-slot'));
  await label('模組標題').fill('深夜歌回 · 夏日來信');
  await label('直播時間（選填）').fill('週五 21:00（台灣時間）');
  await label('連結網址').fill('https://example.org/live');
  await button('加入興趣與偏好').click();
  await label('偏好標籤').fill('獨立音樂、旅行、手沖咖啡');
  await button('改全寬').click();
  await button('改半寬').click();
  await block(3).dragTo(block(2));
  assert.equal(await board.locator('article').nth(1).locator('.board-preferences').count(),1);
  await button('加入自由筆記').click();
  await label('筆記內容').fill('下一次見面時，帶一首你最喜歡的歌吧。');
  await button('改全寬').click();
  await button('加入外部連結').click();
  await button('移除模組').click();
  await button('復原移除').click();
  await block(5).click();
  await button('移除模組').click();
  await block(3).click();
  await page.locator('.board-editor').evaluate(el=>el.scrollIntoView({block:'center'}));
  await capture(page.locator('.board-editor'),'artist-editor');
  await button('預覽草稿').click();
  const preview=page.getByRole('dialog',{name:'藝人頁草稿'});
  await preview.getByText('深夜歌回 · 夏日來信').waitFor();
  const getCatalog=async()=> (await page.request.get(url+'v1/creators?include=plans')).json();
  assert.ok(!JSON.stringify(await getCatalog()).includes('夏日來信'));
  await button('關閉預覽').click();
  await page.setViewportSize({width:390,height:844});
  await button('往前移動').click();
  assert.equal(await board.locator('article').nth(1).locator('.board-stream').count(),1);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await button('儲存並發布').click();
  await page.getByText(/已儲存到資料庫/).waitFor();
  await page.reload();
  await button('藝人拼貼板').click();
  await board.getByText('深夜歌回 · 夏日來信').waitFor();
  assert.equal(await label('藝人名稱').inputValue(),'森野凪・夜間電台');
  const artist = (await getCatalog()).items.find(item=>item.slug==='nagi');
  assert.deepEqual(artist.board.map(b=>b.kind),['intro','stream','preferences','note']);
  const guest=await browser.newPage({viewport:{width:1440,height:1060}});
  try {
    await guest.goto(url);
    await guest.locator('.creator-card').filter({hasText:'森野凪・夜間電台'}).click();
    await guest.locator('.profile-hero h1').filter({hasText:'森野凪・夜間電台'}).waitFor();
    assert.ok((await guest.locator('.profile-portrait').evaluate(el=>getComputedStyle(el).backgroundImage)).includes(artist.portraitUrl));
    await guest.locator('.board-chips').getByText('旅行').waitFor();
    const live=guest.locator('.board-stream a');
    assert.equal(await live.getAttribute('href'),'https://example.org/live');
    await capture(guest.locator('.profile-layout>div').first(),'artist-public');
    await guest.setViewportSize({width:390,height:844});
    assert.ok(await guest.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
    await capture(guest.locator('.creator-board'),'artist-mobile');
  } finally {await guest.close();}
  console.log('PASS: avatar, editable name, drag-in, reorder, sizing, removal, private preview, publish and mobile public board.');
}
