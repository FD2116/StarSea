import assert from 'node:assert/strict';

const button = (page,name) => page.getByRole('button',{name, exact:true});
const messages = page => page.locator('.live-feed article');
const uploads = page => messages(page).filter({has:page.locator('.media-sound')});

async function play(audio) {
  await audio.waitFor({state:'attached'});
  const player = audio.locator('..');
  // Observe PCM at the playback output. A moving playhead alone cannot verify sound.
  await audio.evaluate(async el => {
    const context = new AudioContext();
    await context.resume();
    const meter = context.createAnalyser();
    context.createMediaElementSource(el).connect(meter).connect(context.destination);
    const values = new Float32Array(meter.fftSize);
    const interval = setInterval(() => {
      meter.getFloatTimeDomainData(values);
      if (values.some(value => Math.abs(value)>0.001)) el.dataset.signal='yes';
    },15);
    el.stopMeter = () => {clearInterval(interval); void context.close();};
  });
  await player.locator('.voice-play').click();
  await player.locator('audio[data-signal="yes"]').waitFor({state:'attached', timeout:6500});
  assert.ok(await audio.evaluate(el => el.currentTime>0 && !el.muted && el.volume>0));
  if (await audio.evaluate(el => !el.paused)) await player.locator('.voice-play').click();
  await player.locator('.voice-speed').click();
  assert.equal(await audio.evaluate(el => el.playbackRate),1.5);
  await player.getByRole('slider').press('Home');
  await audio.evaluate(el => el.stopMeter());
}

async function mediaMessage(page, owner) {
  const input = page.getByLabel('選擇聊天圖片');
  await input.setInputFiles('public/assets/creators.png');
  await page.getByAltText('待傳圖片預覽').waitFor();
  if (!owner) {
    await button(page,'移除圖片').click();
    await input.setInputFiles('public/assets/creators.png');
    const count = await messages(page).count();
    await button(page,'測試麥克風').click();
    await page.locator('.media-recording').getByText(/有收音/).waitFor();
    await page.locator('.media-recording time').filter({hasText:/00:0[1-4]/}).waitFor();
    if (process.env.STARSEA_TEST_SCREENSHOTS==='1') await page.screenshot({path:'artifacts/StarSea-mic-test.png'});
    await button(page,'停止錄音').click();
    await play(page.locator('.media-draft-sound audio'));
    assert.ok(await button(page,'送出留言').isDisabled());
    await button(page,'結束測試').click();
    assert.equal(await messages(page).count(),count);
    // A disabled input track must not leave an apparently playable silent draft.
    await page.evaluate(() => {
      const devices = navigator.mediaDevices;
      const get = devices.getUserMedia.bind(devices);
      devices.getUserMedia=async options => {
        devices.getUserMedia=get;
        const silent = await get(options);
        silent.getAudioTracks()[0].enabled=false;
        return silent;
      };
    });
    await button(page,'開始錄音').click();
    await page.locator('.media-recording').getByText(/音量偏低/).waitFor();
    await button(page,'停止錄音').click();
    await page.getByText(/沒有錄到聲音/).waitFor();
    assert.equal(await page.locator('.media-draft-sound').count(),0);
    await button(page,'開始錄音').click();
    await button(page,'停止錄音').waitFor();
    await button(page,'取消錄音').click();
    await button(page,'開始錄音').waitFor({state:'visible'});
    assert.equal(await page.locator('.media-draft-sound').count(),0);
  }
  await button(page,'開始錄音').click();
  await page.locator('.media-recording time').filter({hasText:/00:0[1-9]/}).waitFor();
  await button(page,'停止錄音').click();
  await play(page.locator('.media-draft-sound audio'));
  assert.ok(await page.locator('.live-compose').evaluate(el => el.scrollWidth <= el.clientWidth + 1));
  if (owner) await page.getByLabel('傳送給所有會員',{exact:true}).fill('圖片和語音廣播');
  const response = page.waitForResponse(r => r.url().endsWith('/messages') && r.request().method()==='POST');
  await button(page,owner?'送出給所有會員':'送出留言').click();
  const saved = await response;
  assert.equal(saved.status(),200,await saved.text());
  await page.locator('.media-drafts').waitFor({state:'hidden'});
}

async function checkFiles(message) {
  const photo = message.locator('.media-photo img');
  await photo.scrollIntoViewIfNeeded();
  assert.ok(await photo.evaluate(async img => {await img.decode();return img.naturalWidth > 0;}));
  await photo.click();
  await button(message,'關閉圖片').click();
  const audio = message.locator('.media-sound audio');
  await play(audio);
  return Promise.all([photo,audio].map(el => el.evaluate(node => node.src)));
}

export async function checkMedia(a,b,creator,admin) {
  await button(creator,'回到聊天室').click();
  await b.getByRole('navigation',{name:'切換聊天室'}).getByRole('button',{name:/星野澪/}).click();
  await b.locator('.live-ok').waitFor();
  await mediaMessage(a,false);
  await creator.locator('.media-sound .signal-bars i').first().waitFor();
  const privateURLs = await checkFiles(uploads(creator).first());
  const sound = await (await creator.request.get(privateURLs[1])).body();
  assert.equal(sound.subarray(0,4).toString(),'RIFF');
  assert.ok(sound.subarray(44).some(byte => byte !== 0),'recording contains audio samples');
  for (const url of privateURLs) {
    assert.equal((await b.request.get(url)).status(),404);
    assert.equal((await admin.request.get(url)).status(),403);
  }
  await creator.setViewportSize({width:1360,height:940});
  await mediaMessage(creator,true);
  await b.getByText('圖片和語音廣播',{exact:true}).waitFor({timeout:6000});
  assert.equal(await uploads(b).count(),1);
  const broadcastURLs = await checkFiles(uploads(b).first());
  await a.reload();
  await a.locator('.live-ok').waitFor();
  assert.deepEqual(await checkFiles(uploads(a).first()),privateURLs);
  assert.deepEqual(await checkFiles(uploads(a).last()),broadcastURLs);
  assert.equal(await uploads(a).count(),2);
  assert.ok(await a.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
  if (process.env.STARSEA_TEST_SCREENSHOTS === '1') {
    await a.locator('.live-feed').evaluate(el => { el.scrollTop=el.scrollHeight; });
    await a.screenshot({path:'artifacts/StarSea-media-mobile.png'});
    await a.setViewportSize({width:1440,height:1080});
    await a.locator('.live-feed').evaluate(el => { el.scrollTop=el.scrollHeight; });
    await a.screenshot({path:'artifacts/StarSea-media.png'});
  }
  await creator.reload();
  await button(creator,'日常聊天室').click();
  await creator.locator('.live-ok').waitFor();
  assert.deepEqual(await checkFiles(uploads(creator).first()),privateURLs);
  assert.deepEqual(await checkFiles(uploads(creator).last()),broadcastURLs);
  console.log('PASS: Chrome virtual microphone, preview, real playback, image viewer, private and broadcast media, reload and direct URL checks.');
  return [...privateURLs,...broadcastURLs];
}
