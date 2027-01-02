import { createHash, randomBytes } from 'node:crypto';
import cookie from '@fastify/cookie';
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';
import type { Pool, PoolClient } from 'pg';
import { photo } from './chat-media.js';
import { registerCommunity } from './community.js';
import { z } from 'zod';
import { type Account, updateSchema } from '../../../shared/workspace.js';
import { verifyPassword } from './password.js';
import { publish, workspace } from './studio.js';
import { overview } from './overview.js';

export function problem(reply: FastifyReply, status: number, code: string, title: string) {
  return reply.code(status).type('application/problem+json').send({
    status, code, title, requestId: reply.request.id,
  });
}

const key = 'starsea_session';
const cookieOptions = { path: '/v1', sameSite: 'strict', httpOnly: true } as const;
const tokenHash = (value: string) => createHash('sha256').update(value).digest('hex');
const login = z.strictObject({
  username: z.string().trim().toLowerCase().regex(/^[a-z0-9_-]{1,64}$/),
  password: z.string().min(1).max(256),
});
const fields = 'a.id, a.username, COALESCE((SELECT c.name FROM catalog.public_creators c WHERE c.id=a.creator_id),a.display_name) AS "displayName", a.role, a.creator_id AS "creatorId"';
const denied = (reply: FastifyReply) => problem(reply, 403, 'FORBIDDEN', '此帳號沒有操作權限。');
const expired = (reply: FastifyReply) => problem(reply, 401, 'LOGIN_REQUIRED', '請重新登入後再操作。');

export function registerAccess(app: FastifyInstance, pool: Pool) {
  app.register(cookie);
  app.addHook('onRequest', async (request, reply) => {
    if (['GET', 'HEAD'].includes(request.method)) return;
    const { origin, host } = request.headers;
    if (!host || !/^(127\.0\.0\.1|localhost):\d+$/.test(host) ||
        origin !== 'http://' + host || request.headers['x-starsea-action'] !== '1') {
      return denied(reply);
    }
  });

  async function account(request: FastifyRequest, db: Pool | PoolClient = pool): Promise<Account | null> {
    const token = request.cookies[key];
    if (!token) return null;
    const { rows } = await db.query(`SELECT ${fields} FROM identity.sessions s
      JOIN identity.accounts a ON a.id=s.account_id
      WHERE s.token_hash=$1 AND s.expires_at>now() AND a.enabled`, [tokenHash(token)]);
    return rows[0] ?? null;
  }

  const notifyRoom = registerCommunity(app,pool,account);

  // The local API only listens on loopback. Bound parallel password work and attempts per minute.
  let windowEnd = 0, attempts = 0, pending = 0;
  app.post('/v1/auth/login', async (request, reply) => {
    if (Date.now() >= windowEnd) { windowEnd = Date.now() + 60000; attempts = 0; }
    if (++attempts > 20 || pending >= 3) return problem(reply, 429, 'SLOW_DOWN', '登入次數過多，請稍後再試。');
    const input = login.safeParse(request.body);
    if (!input.success) return problem(reply, 400, 'BAD_LOGIN', '請輸入帳號與密碼。');
    pending++;
    try {
      const { rows: [row] } = await pool.query(`SELECT ${fields}, a.password_hash FROM identity.accounts a
        WHERE a.username=$1 AND a.enabled`, [input.data.username]);
      if (!await verifyPassword(input.data.password, row?.password_hash) || !row) {
        return problem(reply, 401, 'INVALID_LOGIN', '帳號或密碼錯誤。');
      }
      const token = randomBytes(32).toString('base64url');
      await pool.query(`WITH removed AS (
          DELETE FROM identity.sessions WHERE expires_at<=now() OR token_hash=$1
        ) INSERT INTO identity.sessions (token_hash, account_id, expires_at)
          VALUES ($2,$3,now()+interval '8 hours')`,
      [tokenHash(request.cookies[key] ?? ''), tokenHash(token), row.id]);
      reply.setCookie(key, token, { ...cookieOptions, maxAge: 8 * 3600 });
      const { password_hash: _, ...user } = row;
      return { user };
    } finally { pending--; }
  });

  app.get('/v1/me', async request => ({ user: await account(request) }));
  app.post('/v1/auth/logout', async (request, reply) => {
    await pool.query('DELETE FROM identity.sessions WHERE token_hash=$1', [tokenHash(request.cookies[key] ?? '')]);
    reply.clearCookie(key, cookieOptions);
    return { user: null };
  });

  app.get('/v1/admin/overview', async (request, reply) => {
    const user = await account(request);
    if (!user) return expired(reply);
    if (user.role !== 'admin') return denied(reply);
    return overview(pool);
  });

  const path = '/v1/studio/:creatorId';
  type Params = { Params: { creatorId: string } };
  app.get<Params>(path, async (request, reply) => {
    const user = await account(request);
    if (!user) return expired(reply);
    if (user.role !== 'creator' || user.creatorId !== request.params.creatorId) return denied(reply);
    return await workspace(pool, user.creatorId) ?? problem(reply, 404, 'NOT_PUBLISHED', '創作者尚未公開。');
  });

  app.put<Params>(path, { bodyLimit: 1_550_000 }, async (request, reply) => {
    const user = await account(request);
    if (!user) return expired(reply);
    if (user.role !== 'creator' || user.creatorId !== request.params.creatorId) return denied(reply);
    const input = updateSchema.safeParse(request.body);
    if (!input.success) return problem(reply, 400, 'INVALID_INPUT', '請檢查姓名、圖片、拼貼板和方案欄位，保留 1 至 12 個名稱不同的等級。');
    // Re-encode only after authorization, before taking the publication lock.
    const { avatar:upload } = input.data;
    let avatar:Buffer|null|undefined;
    if (upload===null) avatar=null;
    else if (upload) {
      const [header,encoded] = upload.split(',');
      avatar=(await photo(Buffer.from(encoded,'base64'),header.slice(5,-7),true)).content;
    }
    const client = await pool.connect();
    try {
      await client.query('BEGIN');
      const result = await publish(client, user.creatorId, user.id, input.data, avatar);
      if (typeof result === 'string') {
        await client.query('ROLLBACK');
        if (result === 'conflict') return problem(reply, 409, 'STALE', '其他分頁已更新資料。請先複製草稿，再載入最新版本。');
        if (result === 'invalid') return problem(reply, 400, 'INVALID_PLAN', '方案不屬於目前的公開目錄。');
        return problem(reply, 404, 'NOT_PUBLISHED', '創作者尚未公開。');
      }
      await client.query('COMMIT');
      if (result.changed) notifyRoom(user.creatorId);
      return result;
    } catch (error) {
      await client.query('ROLLBACK').catch(() => {});
      throw error;
    } finally {
      client.release();
    }
  });
}
