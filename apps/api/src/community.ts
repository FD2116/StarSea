import { PassThrough } from 'node:stream';
import multipart from '@fastify/multipart';
import { parseUpload, serveMedia } from './chat-media.js';
import type { FastifyInstance, FastifyRequest, FastifyReply } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { z } from 'zod';
import type { Account } from '../../../shared/workspace.js';
import { actionInput, campaignInput, checkInInput, fulfillInput, messageInput, moderationInput, redeemInput } from '../../../shared/community.js';
import { authorize, checkIn, fulfill, getMedia, getRules, history, manageMessage, readRoom, redeem, RoomError, send, startCampaign, transact, type Viewer } from './community-store.js';

type Context = { Params: { creatorId: string } };
type Request = FastifyRequest<Context>;
type Resolve = (request: FastifyRequest, db?: Pool | PoolClient) => Promise<Account | null>;

export function registerCommunity(app: FastifyInstance, pool: Pool, resolve: Resolve) {
  app.register(multipart);
  const root = '/v1/rooms/:creatorId';
  const listeners = new Set<{ view: Viewer; stream: PassThrough }>();
  const notify = (artist: string, target?: string, personal=false) => {
    for (const { view, stream } of listeners) {
      if (stream.destroyed || stream.writableEnded) continue;
      if (view.artist !== artist || (target && (personal || !view.owner) && target !== view.user.id)) continue;
      // No names, message text or balance on the wire. Re-read through the authenticated query.
      if (!stream.write('event: refresh\ndata: {}\n\n')) stream.end();
    }
  };
  app.addHook('preClose', async () => { for (const item of listeners) item.stream.end(); });

  function roomId(req: Request) {
    if (!z.uuid().safeParse(req.params.creatorId).success) throw new RoomError(400,'聊天室代碼有誤。');
    return req.params.creatorId.toLowerCase();
  }
  async function view(req: Request, db: Pool | PoolClient) {
    const user = await resolve(req,db);
    if (req.headers['x-starsea-viewer'] && req.headers['x-starsea-viewer'] !== user?.id) {
      throw new RoomError(401, '帳號已變更，請重新整理。');
    }
    return authorize(db,user,roomId(req));
  }
  function restrict(v: Viewer, role: 'creator' | 'fan' | 'both') {
    if (role !== 'both' && v.user.role !== role) throw new RoomError(403,'這個帳號沒有操作權限。');
  }
  function parse<T>(schema: z.ZodType<T>, value: unknown) {
    const parsed = schema.safeParse(value);
    if (!parsed.success) throw new RoomError(400, '請確認欄位長度、點數及數量。');
    return parsed.data;
  }
  const read = <T>(handler: (db: PoolClient, v: Viewer, req: Request) => Promise<T>) => async (req: Request) => {
    const db = await pool.connect();
    try {
      await db.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
      const result = await handler(db,await view(req,db),req);
      await db.query('COMMIT');
      return result;
    } catch (error) {
      await db.query('ROLLBACK').catch(() => {});
      throw error;
    } finally { db.release(); }
  };
  app.get<Context>(root, read((db, v) => readRoom(db,v)));
  app.get<{ Params: Context['Params'] & { mediaId:string } }>(root + '/media/:mediaId', async (req,reply) => {
    const mediaId = parse(z.uuid(),req.params.mediaId);
    const file = await read((db,v) => getMedia(db,v,mediaId))(req);
    return serveMedia(reply,file,req.headers.range);
  });
  app.get<Context>(root + '/history', read((db, v, req) =>
    history(db,v,parse(z.strictObject({ before: z.uuid() }),req.query).before)));
  app.get<Context>(root + '/moderation', read(async (db,v) => {
    restrict(v,'creator');
    return getRules(db,v.artist);
  }));

  app.get<Context>(root + '/events', async (req, reply: FastifyReply) => {
    const v = await view(req,pool);
    const stream = new PassThrough();
    const item = { view: v, stream };
    listeners.add(item);
    // Heartbeats also recover missed notifications after suspension and recheck grants.
    const timer = setInterval(async () => {
      try {
        const next = await view(req,pool);
        if (v.user.id !== next.user.id || next.owner !== v.owner) throw new Error('Session changed');
        if (!stream.destroyed && !stream.writableEnded) stream.write('event: refresh\ndata: {}\n\n');
      } catch {
        if (!stream.destroyed && !stream.writableEnded) stream.end('event: revoked\ndata: {}\n\n');
      }
    }, 20000);
    const dispose = () => { clearInterval(timer); listeners.delete(item); };
    reply.raw.once('close',dispose);
    stream.once('close',dispose);
    stream.write('retry: 2000\nevent: refresh\ndata: {}\n\n');
    return reply.type('text/event-stream').header('x-accel-buffering','no').send(stream);
  });

  const write = (role: 'creator' | 'fan' | 'both', handler:
    (db: PoolClient, v: Viewer, body: unknown) => Promise<{ result: unknown; target?: string }>) =>
    async (req: Request) => {
      const artist = roomId(req);
      const { result, target } = await transact(pool, artist, async db => {
        const v = await view(req,db);
        restrict(v,role);
        return handler(db,v,req.body);
      });
      notify(artist,target);
      return result;
    };
  app.post<Context>(root + '/message-actions', async req => {
    const artist = roomId(req);
    const input = parse(actionInput,req.body);
    const v = await transact(pool,artist,async db => {
      const viewer = await view(req,db);
      await manageMessage(db,viewer,input);
      return viewer;
    });
    const personal = input.action !== 'recall';
    notify(artist,personal || !v.owner ? v.user.id : undefined,personal);
    return {ok:true};
  });
  app.post<Context>(root + '/messages', async req => {
    const artist = roomId(req);
    // Reject unauthorized uploads before reading files. Decode outside the transaction lock.
    if (req.isMultipart()) await view(req,pool);
    const input = req.isMultipart() ? await parseUpload(req) : parse(messageInput,req.body);
    const { result, target } = await transact(pool,artist,async db => {
      const v = await view(req,db);
      return { result:await send(db,v,input), target:v.owner ? undefined : v.user.id };
    });
    notify(artist,target);
    return result;
  });
  app.post<Context>(root + '/check-in', write('fan', async (db,v,body) => ({
    result: await checkIn(db,v,parse(checkInInput,body).campaignId), target: v.user.id,
  })));
  app.post<Context>(root + '/redeem', write('fan', async (db,v,body) => ({
    result: await redeem(db,v,parse(redeemInput,body).perkId),
  })));
  app.post<Context>(root + '/fulfill', write('creator', async (db,v,body) => ({
    target: await fulfill(db,v,parse(fulfillInput,body).redemptionId), result: { ok: true },
  })));
  app.post<Context>(root + '/campaigns', write('creator', async (db,v,body) => ({
    result: await startCampaign(db,v.artist,parse(campaignInput,body)),
  })));
  app.post<Context>(root + '/close', write('creator', async (db,v,body) => {
    const { campaignId } = parse(checkInInput,body);
    const changed = await db.query(`UPDATE community.campaigns SET closed_at=clock_timestamp()
      WHERE creator_id=$1 AND id=$2 AND closed_at IS NULL`, [v.artist,campaignId]);
    if (!changed.rowCount) throw new RoomError(409,'活動已變更。');
    return { result: { ok: true } };
  }));
  app.put<Context>(root + '/moderation', write('creator', async (db,v,body) => {
    const rules = parse(moderationInput,body);
    await db.query(`INSERT INTO community.moderation (creator_id,enabled,terms) VALUES ($1,$2,$3)
      ON CONFLICT (creator_id) DO UPDATE SET enabled=$2,terms=$3`,[v.artist,rules.enabled,rules.words]);
    return { result: rules, target: v.user.id };
  }));
  return notify;
}
