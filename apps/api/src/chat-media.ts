import { createHash } from 'node:crypto';
import type { FastifyReply, FastifyRequest } from 'fastify';
import sharp from 'sharp';
import { mediaFields } from '../../../shared/community.js';
import { imageBytes, imageTypes, maxSeconds, minSamples, sampleRate, wavHeader, waveform } from '../../../shared/media.js';
import { RoomError } from './community-store.js';

type Upload =
  | { kind: 'image'; content: Buffer; width: number; height: number }
  | { kind: 'voice'; content: Buffer; durationMs: number; peaks:number[] };
export type Outgoing = {
  clientId: string; text: string; attachments?: Upload[]; fingerprint?: string;
};

export async function photo(content: Buffer, mime: string, avatar=false): Promise<Extract<Upload,{kind:'image'}>> {
  if (content.length > imageBytes) throw new RoomError(413, '照片上限為 8 MiB。');
  const invalid = new RoomError(422, '請選擇有效的靜態 JPG、PNG 或 WebP 圖片，最多 2,400 萬畫素。');
  const format = content.subarray(0,3).equals(Buffer.from([255,216,255])) ? 'jpeg' :
    content.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])) ? 'png' :
    content.toString('latin1',0,4) === 'RIFF' && content.toString('latin1',8,12) === 'WEBP' ? 'webp' : '';
  if (!imageTypes.includes(mime) || mime !== 'image/' + format) throw invalid;
  try {
    const pipeline = sharp(content, { limitInputPixels: 24_000_000, failOn: 'warning' });
    const info = await pipeline.metadata();
    if (info.format !== format || (info.pages ?? 1) > 1 || info.width > 12000 || info.height > 12000) throw invalid;
    // Decode and re-encode pixels without original EXIF, GPS, filenames or trailing data.
    const output = await pipeline.rotate().resize(avatar
      ? {width:512,height:512,fit:'cover'}
      : {width:2048,height:2048,fit:'inside',withoutEnlargement:true})
      .webp({ quality:87 }).toBuffer({ resolveWithObject:true });
    if (output.data.length > imageBytes) throw invalid;
    return { kind:'image', width:output.info.width, height:output.info.height, content:output.data };
  } catch { throw invalid; }
}

function recording(content: Buffer, mime: string): Upload {
  const samples = (content.length - 44) / 2;
  if (mime !== 'audio/wav' || !Number.isInteger(samples) || samples < minSamples ||
    samples > sampleRate * maxSeconds || !content.subarray(0,44).equals(wavHeader(samples))) {
    throw new RoomError(422, '語音格式有誤或超過 60 秒，請重新錄製。');
  }
  const peaks = waveform(new DataView(content.buffer,content.byteOffset + 44,content.length - 44));
  return { kind:'voice', durationMs:Math.round(samples * 1000 / sampleRate), content, peaks };
}

export async function parseUpload(req: FastifyRequest): Promise<Outgoing> {
  const invalid = new RoomError(400, '請附上一張圖片或一段語音，每種最多一份。');
  if (Number(req.headers['content-length']) > imageBytes + 2_000_000) throw new RoomError(413,'附件太大。');
  const fields: Record<string,string> = Object.create(null);
  const files = new Map<string,{ data:Buffer; mime:string }>();
  for await (const part of req.parts({ limits: {
    fields:2, files:2, parts:5, fieldNameSize:32, fieldSize:2200, fileSize:imageBytes + 1,
  }})) {
    const key = part.fieldname;
    if (part.type === 'field') {
      if (part.fieldnameTruncated || part.valueTruncated || typeof part.value !== 'string' ||
        !['clientId','text'].includes(key) || key in fields) throw invalid;
      fields[key] = part.value;
    } else {
      if (!['image','voice'].includes(key) || files.has(key)) {
        part.file.resume();
        throw invalid;
      }
      const data = await part.toBuffer();
      if (part.file.truncated) throw new RoomError(413, '附件太大。');
      files.set(key,{ data, mime:part.mimetype });
    }
  }
  const result = mediaFields.safeParse(fields);
  if (!result.success || files.size === 0) throw invalid;
  const hash = createHash('sha256');
  const attachments: Upload[] = [];
  for (const kind of ['image','voice']) {
    const file = files.get(kind);
    if (!file) continue;
    hash.update(kind + ':' + file.data.length + ':').update(file.data);
    attachments.push(kind === 'image' ? await photo(file.data,file.mime) : recording(file.data,file.mime));
  }
  return { ...result.data, attachments, fingerprint:hash.digest('hex') };
}

export function serveMedia(reply: FastifyReply, file: {kind:string; content:Buffer}, range?: string) {
  const { content, kind } = file;
  reply.type(kind === 'image' ? 'image/webp' : 'audio/wav')
    .header('Cache-Control','private, no-store')
    .header('X-Content-Type-Options','nosniff')
    .header('Cross-Origin-Resource-Policy','same-origin')
    .header('Accept-Ranges','bytes');
  if (!range) return reply.send(content);
  // Browsers may seek with open-ended or suffix byte ranges.
  const match = /^bytes=(\d*)-(\d*)$/.exec(range);
  const start = match?.[1] ? Number(match[1]) : Math.max(0,content.length - Number(match?.[2]));
  const end = match?.[1] && match[2] ? Math.min(Number(match[2]),content.length-1) : content.length-1;
  if (!match || !Number.isSafeInteger(start) || start > end) {
    return reply.code(416).header('Content-Range','bytes */' + content.length).send();
  }
  return reply.code(206).header('Content-Range',`bytes ${start}-${end}/${content.length}`)
    .send(content.subarray(start,end+1));
}
