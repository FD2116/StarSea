import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { Client, Pool } from 'pg';
import type { HistoryPage, Room } from '../shared/community.js';
import { recordVerifiedMembership } from '../apps/api/src/membership-events.js';
import { verifyMedia } from './chat-media.js';

export async function verifyCommunity(app: FastifyInstance, owner: Client, writer: Pool,
  artist: string, other: string, cookies: Record<string,string>) {
  const url = '/v1/rooms/' + artist;
  async function request(user: string, path = '', payload?: object, status = 200, room = url) {
    const method = !payload ? 'GET' : path === '/moderation' ? 'PUT' : 'POST';
    const res = await app.inject({
      method, url: room + path, payload, headers: { host: '127.0.0.1:5173', origin: 'http://127.0.0.1:5173',
        'x-starsea-action': '1', cookie: cookies[user] ?? '' },
    });
    assert.equal(res.statusCode, status, user + ' ' + path + ' ' + res.json().title);
    return res.json();
  }
  const get = (name: string): Promise<Room> => request(name);
  await request('guest','',undefined,401);
  await request('admin','',undefined,403);
  await request('nagi','/events',undefined,403);
  await request('nagi','/history?before='+randomUUID(),undefined,403);
  await request('fan','/moderation',undefined,403);
  await request('fan','/moderation',{enabled:false,words:[]},403);
  await request('fan','/messages',{clientId:randomUUID(),text:'a',broadcast:true},400);
  await request('mio','/messages',{clientId:randomUUID(),text:'a',fanId:randomUUID()},400);
  await request('mio','/moderation',{enabled:true,words:['ABC']});
  await request('fan','/messages',{text:'Ａ b C',clientId:randomUUID()},422);
  const initial = await get('fan');
  assert.equal(initial.wallet?.balance,0);
  const campaignId = initial.campaign!.id;
  const check = () => request('fan','/check-in',{campaignId});
  const day = await Promise.all([check(),check()]);
  assert.equal(day[0].points + day[1].points,10);
  const msg = { text:'僅粉絲甲和創作者',clientId:randomUUID() };
  const send = () => request('fan','/messages',msg);
  const sent = await Promise.all([send(),send()]);
  assert.equal(sent[0].id,sent[1].id);
  assert.equal(sent[0].points + sent[1].points,20);
  await request('fan','/messages',{...msg,text:'changed'},409);
  await request('fan','/messages',{...msg,text:'  '},400);
  await request('fan2','/messages',{text:'乙的內容',clientId:randomUUID()});
  await request('mio','/messages',{text:'公開廣播',clientId:randomUUID()});
  assert.deepEqual((await get('fan')).messages.map(row => row.text),[msg.text,'公開廣播']);
  assert.deepEqual((await get('fan2')).messages.map(row => row.text),['乙的內容','公開廣播']);
  assert.equal((await get('mio')).messages.length,3);
  const otherRoom = await request('fan','',undefined,200,'/v1/rooms/'+other) as Room;
  assert.equal(otherRoom.wallet?.balance,0);
  assert.equal(otherRoom.messages.length,0);
  assert.equal((await get('mio')).wallet,null);
  assert.equal((await get('fan')).stats,null);
  const photo = initial.campaign!.perks[0];
  await request('fan2','/redeem',{perkId:photo.id},409);
  await request('fan','/redeem',{perkId:otherRoom.campaign!.perks[0].id},409);
  const claim = () => request('fan','/redeem',{perkId:photo.id});
  const claimed = await Promise.all([claim(),claim()]);
  assert.equal(claimed[0].id,claimed[1].id);
  assert.equal((await get('fan')).wallet?.balance,0);
  assert.equal((await get('fan2')).receipts.length,0);
  const receipt = { redemptionId:claimed[0].id };
  await request('fan','/fulfill',receipt,403);
  await request('nagi','/fulfill',receipt,404,'/v1/rooms/'+other);
  await request('mio','/fulfill',receipt);
  assert.ok((await get('fan')).receipts[0].fulfilled);
  await request('mio','/close',{campaignId});
  await request('fan','/check-in',{campaignId},409);
  const data = {title:'限量活動',checkIn:5,firstMessage:10,perks:[{label:'最後一張',cost:5,stock:1}]};
  await request('fan','/campaigns',data,403);
  const next = await request('mio','/campaigns',data);
  await request('mio','/campaigns',data,409);
  for (const fan of ['fan','fan2']) await request(fan,'/check-in',{campaignId:next.id});
  const perkId=(await get('fan')).campaign!.perks[0].id;
  const race = await Promise.all(['fan','fan2'].map(fan=>app.inject({
    method:'POST',url:url+'/redeem',payload:{perkId},headers:{host:'127.0.0.1:5173',origin:'http://127.0.0.1:5173',
      'x-starsea-action':'1',cookie:cookies[fan]},
  })));
  assert.deepEqual(race.map(r=>r.statusCode).sort(),[200,409]);
  assert.equal((await get('fan')).campaign?.perks[0].left,0);
  assert.equal((await get('mio')).stats?.claimed,1);

  const fanId=initial.viewer;
  const source = {creatorId:artist,fanId,eventId:randomUUID()};
  const balance=(await get('fan')).wallet!.balance;
  assert.equal(await recordVerifiedMembership(writer,{...source,source:'youtube'}),0);
  assert.equal((await get('fan')).wallet!.balance,balance);
  assert.equal(await recordVerifiedMembership(writer,{...source,source:'starsea'}),30);
  assert.equal(await recordVerifiedMembership(writer,{...source,source:'starsea'}),0);
  assert.equal((await get('fan')).wallet!.balance,balance+30);
  await owner.query(`INSERT INTO community.messages(creator_id,sender_id,audience,client_id,body)
    SELECT $1,$2,'private',gen_random_uuid(),'留言' || i FROM generate_series(1,51) i`,[artist,fanId]);
  const last = await get('fan');
  assert.equal(last.messages.length,50);
  assert.ok(last.more);
  const older = await request('fan','/history?before='+last.messages[0].id) as HistoryPage;
  assert.deepEqual(older.messages.map(m=>m.text),[msg.text,'公開廣播','留言1']);
  assert.equal((await request('fan2','/history?before='+last.messages[0].id)).messages.length,0);
  const verifyNoMedia = await verifyMedia(app,artist,other,cookies,get);
  // A new access window starts one microsecond after the last message.
  await owner.query(`UPDATE community.passes SET valid_from=(
    SELECT max(sent_at) + interval '1 microsecond' FROM community.messages WHERE creator_id=$2
  ) WHERE fan_id=$1 AND creator_id=$2`, [fanId,artist]);
  assert.deepEqual((await get('fan')).messages,[]);
  await verifyNoMedia(404);
  assert.deepEqual((await request('fan','/history?before='+last.messages[0].id)).messages,[]);
  await owner.query('UPDATE community.passes SET enabled=false WHERE fan_id=$1 AND creator_id=$2',[fanId,artist]);
  await request('fan','',undefined,403);
  await request('fan','/messages',msg,403);
  await request('fan','/events',undefined,403);
  await verifyNoMedia(403);
}
