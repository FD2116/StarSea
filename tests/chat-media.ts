import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import sharp from 'sharp';
import type { Room } from '../shared/community.js';
import { imageBytes, maxSeconds, sampleRate, wavHeader } from '../shared/media.js';

export async function verifyMedia(app: FastifyInstance, artist:string, other:string,
  cookies:Record<string,string>, get:(name:string) => Promise<Room>) {
  const room = '/v1/rooms/' + artist;
  const image = await sharp({create:{width:32,height:18,channels:3,background:'#2abc91'}})
    .withMetadata().png().toBuffer();
  const voice = Buffer.concat([wavHeader(sampleRate), Buffer.alloc(sampleRate * 2)]);
  const upload = async (name:string, files: [string,Buffer,string][], status:number, text='', clientId:string=randomUUID()) => {
    const data = new FormData();
    data.set('clientId',clientId);
    data.set('text',text);
    for (const [field,bytes,type] of files) data.append(field,new Blob([new Uint8Array(bytes)],{type}),'local');
    const request = new Request('http://localhost',{method:'POST',body:data});
    const response = await app.inject({
      method:'POST',url:room+'/messages',payload:Buffer.from(await request.arrayBuffer()),
      headers:{cookie:cookies[name] ?? '',host:'127.0.0.1:5173',origin:'http://127.0.0.1:5173',
        'content-type':request.headers.get('content-type')!, 'x-starsea-action':'1'},
    });
    assert.equal(response.statusCode,status,name+' '+response.body.slice(0,140));
    return response.json();
  };
  const download = async (name:string,id:string,status=200,range?:string,creator=artist) => {
    const response = await app.inject({ method:'GET',url:'/v1/rooms/'+creator+'/media/'+id,
      headers:{cookie:cookies[name] ?? '',...(range ? {range} : {})} });
    assert.equal(response.statusCode,status,name+' '+range);
    return response;
  };
  const files: [string,Buffer,string][] = [['image',image,'image/png'],['voice',voice,'audio/wav']];
  const before = await get('fan');
  await upload('guest',files,401);
  await upload('admin',files,403);
  await upload('nagi',files,403);
  await upload('fan',[],400);
  await upload('fan',[files[0],files[0]],400);
  await upload('fan',[['image',Buffer.from('<svg/>'),'image/png']],422);
  await upload('fan',[['image',Buffer.alloc(imageBytes+1),'image/png']],413);
  await upload('fan',[['voice',image,'audio/wav']],422);
  const tooLong = maxSeconds * sampleRate+1;
  await upload('fan',[['voice',Buffer.concat([wavHeader(tooLong),Buffer.alloc(tooLong*2)]),'audio/wav']],422);
  await upload('fan',files,422,'A B C');
  const after = await get('fan');
  assert.equal(after.wallet!.balance,before.wallet!.balance);
  assert.equal(after.messages.at(-1)!.id,before.messages.at(-1)!.id);
  const clientId = randomUUID();
  const sent = await upload('fan',files,200,'',clientId);
  const retry = await upload('fan',files,200,'',clientId);
  assert.equal(sent.id,retry.id);
  assert.equal(retry.points,0);
  await upload('fan',[files[0]],409,'',clientId);
  const msg = (await get('mio')).messages.at(-1)!;
  assert.equal(msg.id,sent.id);
  assert.equal(msg.text,'');
  assert.deepEqual(msg.attachments.map(f=>f.kind),['image','voice']);
  const [pic,sound] = msg.attachments;
  const second = await get('fan2');
  for (const file of msg.attachments) {
    assert.ok(!JSON.stringify(second).includes(file.id));
    await download('fan2',file.id,404);
    await download('fan2',file.id,404,'bytes=0-43');
    await download('guest',file.id,401);
    await download('admin',file.id,403);
    await download('nagi',file.id,403);
    await download('fan',file.id,404,undefined,other);
  }
  const read = await download('fan',pic.id);
  assert.match(String(read.headers['cache-control']),/no-store/);
  assert.equal(read.headers['content-type'],'image/webp');
  const info = await sharp(read.rawPayload).metadata();
  assert.deepEqual([info.width,info.height,info.exif],[32,18,undefined]);
  const audio = await download('mio',sound.id);
  assert.equal(audio.headers['content-type'],'audio/wav');
  assert.deepEqual(audio.rawPayload,voice);
  const partial = await download('fan',sound.id,206,'bytes=0-43');
  assert.equal(partial.headers['content-range'],'bytes 0-43/'+voice.length);
  assert.deepEqual(partial.rawPayload,voice.subarray(0,44));
  assert.deepEqual((await download('fan',sound.id,206,'bytes=-8')).rawPayload,voice.subarray(-8));
  await download('mio',sound.id,416,'bytes=99000-');
  await upload('mio',files,200,'照片和語音');
  const broadcast = (await get('fan2')).messages.at(-1)!;
  assert.ok(broadcast.broadcast);
  assert.equal(broadcast.attachments.length,2);
  for (const file of broadcast.attachments) await download('fan2',file.id);
  for (const file of files) {
    await upload('fan',[file],200);
    assert.deepEqual((await get('mio')).messages.at(-1)!.attachments.map(f => f.kind),[file[0]]);
  }
  return async (status:number) => {
    for (const file of [...msg.attachments,...broadcast.attachments]) await download('fan',file.id,status,'bytes=0-1');
  };
}
