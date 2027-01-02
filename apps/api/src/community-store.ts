import { randomUUID } from 'node:crypto';
import type { Pool, PoolClient } from 'pg';
import type { Account } from '../../../shared/workspace.js';
import type { CampaignInput, ChatAccess, HistoryPage, MessageAction, Room } from '../../../shared/community.js';
import type { Outgoing } from './chat-media.js';

export type Viewer = { user: Account; artist: string; owner: boolean; since: string | null; access:ChatAccess };
export class RoomError extends Error {
  constructor(public status: number, message: string, public code='ROOM_ERROR') { super(message); }
}

export async function authorize(db: Pool | PoolClient, user: Account | null, artist: string): Promise<Viewer> {
  if (!user) throw new RoomError(401, '請先登入。');
  const owner = user.role === 'creator' && user.creatorId === artist;
  if (owner || user.role === 'fan') {
    // Keep PostgreSQL microseconds at the start of a grant. JS Date would round down.
    const { rows } = await db.query(`SELECT p.valid_from::text, t.name AS tier, t.display_order AS level,
        COALESCE(t.allow_images,false) AS images, COALESCE(t.allow_voice,false) AS voice
      FROM catalog.public_creators c
      LEFT JOIN community.passes p ON p.creator_id=c.id AND p.fan_id=$2
        AND p.enabled AND p.valid_from <= now() AND (p.valid_until IS NULL OR p.valid_until > now())
      LEFT JOIN catalog.public_plans t ON (t.creator_id,t.plan_id)=(p.creator_id,p.plan_id)
      WHERE c.id=$1 AND ($3 OR p.fan_id IS NOT NULL)`, [artist, user.id, owner]);
    if (rows.length) {
      const { valid_from:since, tier, level, images, voice } = rows[0];
      return { user, artist, owner, since, access:{tier,level,images:owner || images,voice:owner || voice} };
    }
  }
  throw new RoomError(403, '這個帳號沒有此聊天室的權限。');
}

// All writes for a creator share one transaction lock. It also orders chat and point events.
export async function transact<T>(pool: Pool, artist: string, action: (db: PoolClient) => Promise<T>): Promise<T> {
  const db = await pool.connect();
  try {
    await db.query('BEGIN');
    await db.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 3))', [artist]);
    const result = await action(db);
    await db.query('COMMIT');
    return result;
  } catch (error) {
    await db.query('ROLLBACK').catch(() => {});
    throw error;
  } finally { db.release(); }
}

// History, cursors and downloads must all have the same visibility predicate.
const visible = `WITH eligible AS NOT MATERIALIZED (
    SELECT m.*, COALESCE(p.hidden,false) AS hidden, COALESCE(p.saved,false) AS saved
    FROM community.messages m LEFT JOIN community.message_preferences p ON p.account_id=$4 AND p.message_id=m.id
    WHERE m.creator_id=$1 AND ($2 OR (m.sent_at >= $3 AND (m.sender_id=$4 OR m.audience='broadcast')))
  ), visible AS NOT MATERIALIZED (
    SELECT * FROM eligible WHERE NOT hidden
  )`;
const scope = (v: Viewer) => [v.artist, v.owner, v.since, v.user.id];

export async function getMedia(db: PoolClient, v: Viewer, id: string) {
  const { rows } = await db.query<{ kind:string; content:Buffer }>(`${visible}
    SELECT f.kind, f.content FROM community.attachments f JOIN visible m ON m.id=f.message_id
    WHERE f.id=$5 AND m.recalled_at IS NULL`, [...scope(v),id]);
  if (!rows.length) throw new RoomError(404, '找不到附件。');
  return rows[0];
}

export async function history(db: PoolClient, v: Viewer, before?: string): Promise<HistoryPage> {
  const { rows } = await db.query(`${visible}
    SELECT m.id, COALESCE(c.name,a.display_name) AS name, m.body AS text, m.audience='broadcast' AS broadcast, m.sent_at AS time,
      m.sender_id=$4 AS mine, m.recalled_at IS NOT NULL AS recalled,
      ARRAY(SELECT jsonb_strip_nulls(jsonb_build_object('id',f.id,'kind',f.kind,'width',f.width,
        'height',f.height,'durationMs',f.duration_ms,'peaks',f.peaks)) FROM community.attachments f
        WHERE f.message_id=m.id ORDER BY f.kind) AS attachments
    FROM visible m JOIN identity.accounts a ON a.id=m.sender_id
    LEFT JOIN catalog.public_creators c ON c.id=a.creator_id
    WHERE $5::uuid IS NULL OR m.ordinal < (SELECT ordinal FROM visible WHERE id=$5)
    ORDER BY m.ordinal DESC LIMIT 51`, [...scope(v), before ?? null]);
  return { messages: rows.slice(0, 50).reverse(), more: rows.length > 50 };
}

export async function getRules(db: PoolClient, artist: string) {
  const { rows } = await db.query('SELECT enabled,terms AS words FROM community.moderation WHERE creator_id=$1', [artist]);
  return rows[0] as {enabled: boolean; words: string[]} ?? { enabled: true, words: [] };
}

async function current(db: PoolClient, artist: string) {
  const { rows } = await db.query(`SELECT id,title,started_at AS "startedAt",check_in AS "checkIn",
    first_message AS "firstMessage" FROM community.campaigns WHERE creator_id=$1 AND closed_at IS NULL`, [artist]);
  return rows[0] ?? null;
}

const today = "(now() AT TIME ZONE 'Asia/Taipei')::date::text";

export async function readRoom(db: PoolClient, v: Viewer): Promise<Room> {
  const { artist, owner, user } = v;
  const campaign = await current(db, artist);
  const id = campaign?.id ?? null;
  if (campaign) {
    campaign.perks = (await db.query(`SELECT p.id,p.label,p.cost,p.stock,p.stock-count(l.id)::int AS left,
      count(l.id) FILTER (WHERE l.fan_id=$2)>0 AS claimed
      FROM community.perks p LEFT JOIN community.ledger l ON l.perk_id=p.id
      WHERE p.campaign_id=$1 GROUP BY p.id ORDER BY p.cost DESC,p.label`, [id, user.id])).rows;
  }
  const receipts = (await db.query(`SELECT l.id,l.label,l.created_at AS time,-l.amount AS amount,
      f.fulfilled_at AS fulfilled, a.display_name AS name
    FROM community.ledger l JOIN identity.accounts a ON a.id=l.fan_id
    LEFT JOIN community.fulfillments f ON f.redemption_id=l.id
    WHERE l.creator_id=$1 AND l.reason='redemption' AND ($2 OR l.fan_id=$3)
    ORDER BY f.fulfilled_at IS NOT NULL,l.created_at DESC`, [artist, owner, user.id])).rows;
  let stats = null, wallet = null;
  if (owner) {
    stats = (await db.query(`SELECT count(DISTINCT fan_id)::int AS participants,
      COALESCE(sum(amount) FILTER(WHERE amount>0),0)::int AS credits,
      count(*) FILTER(WHERE amount<0)::int AS claimed,
      (SELECT count(*)::int FROM community.messages WHERE creator_id=$1 AND audience='private') AS messages,
      (SELECT count(*)::int FROM community.passes p JOIN identity.accounts a ON a.id=p.fan_id
       WHERE p.creator_id=$1 AND p.enabled AND a.enabled AND p.valid_from<=now()
         AND (p.valid_until IS NULL OR p.valid_until>now())) AS fans
      FROM community.ledger WHERE creator_id=$1 AND campaign_id=$2`, [artist, id])).rows[0];
  } else {
    wallet = (await db.query(`SELECT COALESCE(sum(amount),0)::int AS balance,
      count(*) FILTER (WHERE event_key='day:' || $3::text || ':' || ${today})>0 AS "checkedIn",
      count(*) FILTER (WHERE event_key='first:' || $3::text)>0 AS chatted,
      ARRAY(SELECT jsonb_build_object('id',id,'time',created_at,'label',label,'amount',amount)
        FROM community.ledger WHERE creator_id=$1 AND fan_id=$2 ORDER BY created_at DESC LIMIT 30) AS entries
      FROM community.ledger WHERE creator_id=$1 AND fan_id=$2`, [artist, user.id, id])).rows[0];
  }
  // Invalidate paged history even when the affected message is older than the latest 50.
  const { rows:[state] } = await db.query(`${visible}
    SELECT (count(*) FILTER(WHERE hidden) + count(recalled_at))::int AS "historyRevision",
      COALESCE(array_agg(id) FILTER(WHERE saved AND NOT hidden AND recalled_at IS NULL),'{}') AS "savedIds"
    FROM eligible WHERE hidden OR saved OR recalled_at IS NOT NULL`,scope(v));
  return { viewer:user.id, historyFrom:v.since, access:v.access, ...state, ...await history(db,v),
    campaign, wallet, stats, receipts };
}

export async function manageMessage(db: PoolClient, v: Viewer, {messageId,action}: MessageAction) {
  const { rows:[item] } = await db.query(`${visible}
    SELECT sender_id,hidden,recalled_at FROM eligible WHERE id=$5`,[...scope(v),messageId]);
  if (!item || (item.hidden && action!=='hide')) throw new RoomError(404,'找不到這則訊息。');
  if (action==='recall') {
    if (item.sender_id !== v.user.id) throw new RoomError(403,'只能收回自己送出的訊息。','NOT_SENDER');
    if (item.recalled_at) return;
    await db.query('DELETE FROM community.attachments WHERE message_id=$1',[messageId]);
    await db.query(`UPDATE community.messages SET body='', media_fingerprint=NULL,
      recalled_at=clock_timestamp() WHERE id=$1 AND sender_id=$2`,[messageId,v.user.id]);
    return;
  }
  if (item.recalled_at && action!=='hide') throw new RoomError(409,'這則訊息已收回。');
  await db.query(`INSERT INTO community.message_preferences (account_id,message_id,hidden,saved)
    VALUES ($1,$2,$3,$4) ON CONFLICT (account_id,message_id)
    DO UPDATE SET hidden=excluded.hidden,saved=excluded.saved`,[v.user.id,messageId,action==='hide',action==='save']);
}

async function awardTask(db: PoolClient, v: Viewer, task: 'check_in'|'first_message', expected?: string) {
  const c = await current(db, v.artist);
  if (expected && c?.id !== expected) throw new RoomError(409, '活動已變更，請重新整理。');
  if (!c) return 0;
  const check = task === 'check_in';
  const result = await db.query(`INSERT INTO community.ledger
    (creator_id,fan_id,campaign_id,event_key,reason,amount,label)
    VALUES ($1,$2,$3::uuid,CASE WHEN $4='check_in' THEN 'day:' || $3::uuid::text || ':' || ${today}
      ELSE 'first:' || $3::uuid::text END,$4,$5,$6)
    ON CONFLICT (creator_id,fan_id,event_key) DO NOTHING RETURNING amount`,
  [v.artist,v.user.id,c.id,task,check ? c.checkIn : c.firstMessage,c.title + (check ? ' · 每日簽到' : ' · 首次留言')]);
  return result.rows[0]?.amount ?? 0;
}

export async function checkIn(db: PoolClient, v: Viewer, campaignId: string) {
  return { points: await awardTask(db,v,'check_in',campaignId) };
}

const normalize = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\s+/g, '');

export async function send(db: PoolClient, v: Viewer, input: Outgoing) {
  const { artist,owner,user } = v;
  const fingerprint = input.fingerprint ?? null;
  const existing = (await db.query(`SELECT id,body,media_fingerprint,recalled_at FROM community.messages
    WHERE creator_id=$1 AND sender_id=$2 AND client_id=$3`, [artist,user.id,input.clientId])).rows[0];
  if (existing) {
    if (existing.recalled_at) throw new RoomError(409,'這則訊息已收回。');
    if (existing.body !== input.text || existing.media_fingerprint !== fingerprint) {
      throw new RoomError(409, '這次送出的內容不一致。');
    }
    return { id: existing.id, points: 0 };
  }
  if (!owner) {
    for (const file of input.attachments ?? []) {
      const image = file.kind === 'image';
      if (!(image ? v.access.images : v.access.voice)) {
        throw new RoomError(403,'目前等級未開放傳送'+(image?'圖片':'語音')+'，請先移除附件。','MEDIA_FORBIDDEN');
      }
    }
    const rules = await getRules(db,artist);
    if (rules.enabled && rules.words.some(word => normalize(input.text).includes(normalize(word)))) {
      throw new RoomError(422, '這則訊息包含聊天室限制的詞語，請修改後再傳送。');
    }
  }
  const { rows } = await db.query(`INSERT INTO community.messages
    (creator_id,sender_id,audience,client_id,body,media_fingerprint)
    VALUES ($1,$2,$3,$4,$5,$6) RETURNING id`,
  [artist,user.id,owner ? 'broadcast' : 'private',input.clientId,input.text,fingerprint]);
  for (const file of input.attachments ?? []) {
    await db.query(`INSERT INTO community.attachments (message_id,kind,content,width,height,duration_ms,peaks)
      VALUES ($1,$2,$3,$4,$5,$6,$7)`, [rows[0].id,file.kind,file.content,
      file.kind === 'image' ? file.width : null,file.kind === 'image' ? file.height : null,
      file.kind === 'voice' ? file.durationMs : null,file.kind === 'voice' ? file.peaks : null]);
  }
  return { id: rows[0].id, points: owner ? 0 : await awardTask(db,v,'first_message') };
}

export async function redeem(db: PoolClient, v: Viewer, perkId: string) {
  const { rows: [gift] } = await db.query(`SELECT p.*, c.title,
    (SELECT count(*) FROM community.ledger WHERE perk_id=p.id)::int AS used,
    (SELECT COALESCE(sum(amount),0) FROM community.ledger WHERE creator_id=$1 AND fan_id=$2)::int AS balance,
    (SELECT id FROM community.ledger WHERE perk_id=p.id AND fan_id=$2) AS receipt
    FROM community.perks p JOIN community.campaigns c ON c.id=p.campaign_id
    WHERE c.creator_id=$1 AND p.id=$3 AND c.closed_at IS NULL`, [v.artist,v.user.id,perkId]);
  if (!gift) throw new RoomError(409, '這項福利已無法兌換。');
  if (gift.receipt) return { id: gift.receipt };
  if (gift.used >= gift.stock) throw new RoomError(409, '已兌換完畢。');
  if (gift.balance < gift.cost) throw new RoomError(409, '點數不足，先完成活動任務吧。');
  const id = randomUUID();
  await db.query(`INSERT INTO community.ledger
    (id,creator_id,fan_id,campaign_id,perk_id,reason,event_key,amount,label)
    VALUES ($1,$2,$3,$4,$5,'redemption',$6,$7,$8)`,
  [id,v.artist,v.user.id,gift.campaign_id,perkId,'redeem:'+perkId,-gift.cost,gift.title + ' · ' + gift.label]);
  return { id };
}

export async function fulfill(db: PoolClient, v: Viewer, id: string) {
  const { rows } = await db.query(`SELECT fan_id FROM community.ledger
    WHERE id=$1 AND creator_id=$2 AND reason='redemption'`, [id,v.artist]);
  if (!rows.length) throw new RoomError(404, '找不到這筆兌換。');
  await db.query(`INSERT INTO community.fulfillments (redemption_id,actor_id)
    VALUES ($1,$2) ON CONFLICT DO NOTHING`, [id,v.user.id]);
  return rows[0].fan_id as string;
}

export async function startCampaign(db: PoolClient, artist: string, data: CampaignInput) {
  if (await current(db,artist)) throw new RoomError(409, '請先結束目前活動。');
  const { rows: [campaign] } = await db.query(`INSERT INTO community.campaigns
    (creator_id,title,check_in,first_message) VALUES ($1,$2,$3,$4) RETURNING id`,
  [artist,data.title,data.checkIn,data.firstMessage]);
  for (const perk of data.perks) {
    await db.query(`INSERT INTO community.perks (campaign_id,label,cost,stock) VALUES ($1,$2,$3,$4)`,
      [campaign.id,perk.label,perk.cost,perk.stock]);
  }
  return campaign;
}
