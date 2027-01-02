import assert from 'node:assert/strict';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import type { Update, Workspace } from '../shared/workspace.js';

export async function verifyBoard(app:FastifyInstance, id:string, other:string, creator:string, fan:string, admin:string) {
  const path = '/v1/studio/'+id;
  const headers = {host:'127.0.0.1:5173',origin:'http://127.0.0.1:5173','x-starsea-action':'1'};
  async function get(url:string,cookie='',status=200) {
    const res=await app.inject({method:'GET',url,headers:{cookie}});
    assert.equal(res.statusCode,status,url);
    return res;
  }
  const current:Workspace = (await get(path,creator)).json();
  const {detail,revision} = current;
  const board:Update['board']=[
    {kind:'stream',title:'翻唱之夜',url:'https://example.org/live',when:'週五',wide:true},
    {kind:'preferences',title:'我的喜好',text:'遊戲、雜談',wide:false},
    {kind:'note',title:'一起玩',text:'週末見',wide:false},
    {kind:'color',title:'海藍',hex:'#00ccee',wide:false,span:'third'},
    {kind:'countdown',title:'見面會',at:'2030-09-29T19:00',wide:false,span:'two-thirds'},
    {kind:'question',title:'最愛的樂器？',answer:'鋼琴',wide:true},
  ];
  const bytes = await sharp({create:{width:42,height:65,channels:3,background:'#4783be'}}).withMetadata().png().toBuffer();
  const appearance={palette:'blue',frame:'cover',glass:'clear'};
  assert.deepEqual(detail.appearance,{palette:'auto',frame:'orbit',glass:'frost'});
  const data = {revision,appearance,name:'澪的頻道', nameEn:'Mio Live',board,
    avatar:'data:image/png;base64,'+bytes.toString('base64'),title:detail.creator.title,intro:'未公開的自介',
    plans:detail.plans.map(({id:_,currency:__,...plan})=>plan)};
  async function put(payload:object,status=200,cookie=creator,url=path) {
    const res=await app.inject({method:'PUT',url,headers:{...headers,cookie},payload});
    assert.equal(res.statusCode,status,res.body.slice(0,120));
    return res.json() as Workspace;
  }
  await put(data,403,fan);
  await put(data,403,admin);
  await put(data,403,creator,'/v1/studio/'+other);
  await put({...data,board:[{...board[0],url:'javascript:alert(1)'}]},400);
  await put({...data,board:[{...board[0],url:'https://user:pw@example.org'}]},400);
  await put({...data,board:Array(2).fill({kind:'intro',wide:true})},400);
  await put({...data,board:Array(11).fill(board[1])},400);
  await put({...data,board:[{...board[1],html:'test'}]},400);
  await put({...data,name:' '},400);
  await put({...data,appearance:{...appearance,glass:'unknown'}},400);
  await put({...data,appearance:{...appearance,css:'arbitrary'}},400);
  await put({...data,board:[{...board[3],hex:'red'}]},400);
  await put({...data,board:[{...board[3],wide:true}]},400);
  await put({...data,board:[{...board[4],at:'2027-02-29T24:61'}]},400);
  await put({...data,board:[{...board[5],answer:''}]},400);
  await put({...data,avatar:'data:image/png;base64,dGVzdA=='},422);
  const published=await put(data);
  assert.notEqual(published.revision,revision);
  assert.deepEqual(published.detail.plans,detail.plans);
  assert.equal(published.detail.intro,data.intro);
  await put(data,409);
  const publicPage=(await get('/v1/creators/'+id)).json();
  assert.equal(publicPage.intro,'');
  assert.equal(publicPage.creator.name,data.name);
  assert.deepEqual(publicPage.board,board);
  assert.deepEqual(publicPage.appearance,appearance);
  const listed=await get('/v1/creators?include=plans');
  assert.ok(!listed.body.includes(data.intro));
  assert.ok(!listed.body.includes('base64'));
  assert.equal((await get('/v1/creators?q=Mio%20Live')).json().total,1);
  const avatar=publicPage.creator.portraitUrl;
  assert.ok(avatar.startsWith('/v1/creators/'+id+'/avatar/'));
  const pic=await get(avatar);
  const info=await sharp(pic.rawPayload).metadata();
  assert.deepEqual([info.format,info.width,info.height,info.exif],['webp',512,512,undefined]);
  await get(avatar.replace(id,other),'',404);
  const audit=(await get('/v1/admin/overview',admin)).json().recent[0];
  assert.match(audit.changes.join(' '),/拼貼板/);
  assert.ok(!JSON.stringify(audit).includes(data.intro));
  assert.match(audit.changes.join(' '),/玻璃/);
  const keep=await put({...data,avatar:undefined,appearance:undefined,revision:published.revision});
  assert.deepEqual(keep.detail.appearance,appearance);
  assert.equal(keep.changed,false);
  const changed=await put({...data,avatar:undefined,appearance:detail.appearance,revision:keep.revision});
  assert.notEqual(changed.revision,keep.revision);
  await put({...data,avatar:undefined,revision:keep.revision},409);
  const restored=await put({...data,appearance:detail.appearance,avatar:null,board:detail.board,name:detail.creator.name,
    nameEn:detail.creator.nameEn,intro:detail.intro,revision:changed.revision});
  assert.deepEqual(restored.detail,detail);
  await get(avatar,'',404);
  console.log('PASS: studio access, validated board, hidden bio, avatar lifecycle, stale edits, audit and rollback.');
}
