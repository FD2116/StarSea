import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import type { Pool } from 'pg';
import { problem, registerAccess } from './access.js';
import { RoomError } from './community-store.js';
import { z } from 'zod';
import { filters, getCreator, listCreators, type Database } from './catalog.js';

export function createApp(db: Database, writer: Pool, logging = false) {
  const app = Fastify({
    logger: logging, logController: new Fastify.LogController({ disableRequestLogging: true }), genReqId: () => randomUUID(),
    requestIdHeader: false, bodyLimit: 16384,
  });
  app.addHook('onRequest', async (request, reply) => {
    reply.header('x-request-id', request.id).header('cache-control', 'no-store');
  });
  app.setNotFoundHandler((_, reply) => problem(reply, 404, 'NOT_FOUND', '找不到資源'));
  app.setErrorHandler((error, request, reply) => {
    if (error instanceof RoomError) return problem(reply,error.status,error.code,error.message);
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) return problem(reply, status, 'INVALID_REQUEST', '請求內容有誤。');
    const code = (error as { code?: string }).code;
    request.log.error({ code, route: request.routeOptions.url }, 'Catalog request failed');
    if (error instanceof z.ZodError) {
      return problem(reply, 500, 'INVALID_CATALOG', '目錄資料格式錯誤');
    }
    return problem(reply, 503, 'CATALOG_UNAVAILABLE', '服務暫時無法使用，請稍後重試。');
  });
  registerAccess(app, writer);

  app.get('/health/live', async () => ({ status: 'ok' }));
  app.get('/health/ready', async () => {
    await db.query('SELECT c.board,c.appearance FROM catalog.public_creators c, catalog.public_plans, catalog.public_avatars LIMIT 0');
    await writer.query('SELECT 1 FROM identity.accounts, identity.sessions, catalog.publication_log LIMIT 0');
    await writer.query(`SELECT p.plan_id,m.recalled_at FROM community.messages m, community.attachments,
      community.passes p, community.ledger, community.message_preferences LIMIT 0`);
    return { status: 'ok', database: 'postgresql' };
  });
  app.get<{Params:{creatorId:string; version:string}}>('/v1/creators/:creatorId/avatar/:version', async (request,reply) => {
    const {creatorId,version} = request.params;
    if (!z.uuid().safeParse(creatorId).success || !z.uuid().safeParse(version).success) {
      return problem(reply,400,'INVALID_ID','頭像代碼有誤');
    }
    const {rows} = await db.query('SELECT avatar FROM catalog.public_avatars WHERE id=$1 AND avatar_id=$2',[creatorId,version]);
    if (!rows.length) return problem(reply,404,'NOT_FOUND','找不到頭像');
    return reply.type('image/webp').header('x-content-type-options','nosniff').send(rows[0].avatar);
  });
  app.get('/v1/creators', async (request, reply) => {
    const query = filters.safeParse(request.query);
    if (!query.success) return problem(reply, 400, 'INVALID_QUERY', '搜尋或分頁條件有誤');
    const page = await listCreators(db, query.data);
    return page ?? problem(reply, 400, 'INVALID_CURSOR', '請從第一頁重新查詢');
  });
  app.get<{ Params: { creatorId: string } }>('/v1/creators/:creatorId', async (request, reply) => {
    const id = z.uuid().safeParse(request.params.creatorId);
    if (!id.success) return problem(reply, 400, 'INVALID_ID', '藝人識別碼格式有誤');
    const detail = await getCreator(db, id.data);
    return detail ?? problem(reply, 404, 'NOT_FOUND', '找不到創作者');
  });
  return app;
}
