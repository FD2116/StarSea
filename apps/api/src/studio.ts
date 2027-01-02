import { createHash, randomUUID } from 'node:crypto';
import type { PoolClient } from 'pg';
import { studioDetail, type Database } from './catalog.js';
import type { Update, Workspace } from '../../../shared/workspace.js';

export async function workspace(db: Database, creatorId: string): Promise<Workspace | null> {
  const data = await studioDetail(db, creatorId);
  if (!data) return null;
  const { creator, intro, plans, board } = data.detail;
  const revision = createHash('sha256').update(JSON.stringify([
    creator.name,creator.nameEn,creator.portraitUrl,creator.title,intro,data.detail.appearance,board,plans,
  ])).digest('hex');
  return { ...data, revision };
}

// Called inside one transaction after matching the session to the requested creator.
export async function publish(client: PoolClient, creatorId: string, actor: string, update: Update, avatar?:Buffer|null) {
  // Serialize publication with sends to apply tier changes at a single, clear boundary.
  await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 3))', [creatorId]);
  const locked = await client.query("SELECT id FROM catalog.creators WHERE id=$1 AND status='published' FOR UPDATE", [creatorId]);
  if (!locked.rowCount) return 'missing';
  const current = await workspace(client, creatorId);
  if (!current) return 'missing';
  if (current.revision !== update.revision) return 'conflict';
  const { creator, intro, plans } = current.detail;
  const original = new Map(plans.map(plan => [plan.planId, plan]));
  if (update.plans.some(plan => plan.planId && !original.has(plan.planId))) return 'invalid';
  const changes: string[] = [];

  const name = update.name ?? creator.name;
  const nameEn = update.nameEn ?? creator.nameEn;
  const appearance = update.appearance ?? current.detail.appearance;
  if (JSON.stringify(appearance)!==JSON.stringify(current.detail.appearance)) changes.push('更新藝人頁的星空配色、封面或玻璃質感');
  const board = update.board ?? current.detail.board;
  if (name!==creator.name || nameEn!==creator.nameEn) changes.push('更新藝人顯示名稱');
  if (JSON.stringify(board)!==JSON.stringify(current.detail.board)) changes.push('更新藝人拼貼板，共 '+board.length+' 個模組');
  if (avatar || (avatar===null && creator.portraitUrl!==current.defaultPortrait.portraitUrl)) {
    await client.query('UPDATE catalog.creators SET avatar_id=$2, avatar=$3 WHERE id=$1',
      [creatorId,avatar ? randomUUID() : null,avatar]);
    changes.push(avatar ? '更換公開頭像' : '還原預設頭像');
  }
  if (changes.length || update.title !== creator.title || update.intro !== intro) {
    if (update.title !== creator.title) changes.push('更新了個人標題');
    if (update.intro !== intro) changes.push('更新了自我介紹');
    await client.query('UPDATE catalog.creators SET title=$2, intro=$3, name=$4, name_en=$5, board=$6, appearance=$7 WHERE id=$1',
      [creatorId, update.title, update.intro, name, nameEn, JSON.stringify(board), JSON.stringify(appearance)]);
  }

  const moved = plans.length !== update.plans.length || plans.some((plan, i) => update.plans[i].planId !== plan.planId);
  if (moved) {
    const retained = new Set(update.plans.map(plan => plan.planId));
    for (const plan of plans) {
      if (!retained.has(plan.planId)) changes.push(`下架「${plan.name}」`);
    }
    // Release existing positions before reordering. All changes are private until commit.
    await client.query('UPDATE catalog.plans SET retired_at=now() WHERE creator_id=$1 AND retired_at IS NULL', [creatorId]);
    if (plans.length === retained.size && plans.every(plan => retained.has(plan.planId))) changes.push('調整方案順序');
  }

  for (const [index, plan] of update.plans.entries()) {
    const previous = plan.planId ? original.get(plan.planId) : undefined;
    const planId = previous?.planId ?? randomUUID();
    const images = plan.allowImages ?? previous?.allowImages ?? true;
    const voice = plan.allowVoice ?? previous?.allowVoice ?? true;
    const edits: string[] = [];
    if (previous) {
      if (previous.name !== plan.name) edits.push(`更名為「${plan.name}」`);
      if (previous.amountTwd !== plan.amountTwd) edits.push(`月費從 ${previous.amountTwd} 元改為 ${plan.amountTwd} 元`);
      if (previous.description !== plan.description) edits.push('更新方案介紹');
      if (previous.allowImages !== images) edits.push((images ? '開放' : '關閉') + '粉絲傳圖片');
      if (previous.allowVoice !== voice) edits.push((voice ? '開放' : '關閉') + '粉絲傳語音');
      if (JSON.stringify(previous.benefits) !== JSON.stringify(plan.benefits)) edits.push('調整會員權益');
      if (edits.length) changes.push(`「${previous.name}」${edits.join('，')}`);
    } else {
      changes.push(`新增「${plan.name}」，月費 ${plan.amountTwd} 元，圖片${images?'開放':'關閉'}、語音${voice?'開放':'關閉'}`);
    }
    if (!moved && !edits.length) continue;
    const version = previous && !edits.length ? previous.id : randomUUID();
    if (!previous) {
      await client.query(`INSERT INTO catalog.plans (id, creator_id, display_order, current_version_id)
        VALUES ($1, $2, $3, $4)`, [planId, creatorId, index + 1, version]);
    } else {
      await client.query(`UPDATE catalog.plans SET current_version_id=$3, retired_at=NULL, display_order=$4
        WHERE id=$1 AND creator_id=$2`, [planId, creatorId, version, index + 1]);
    }
    if (version !== previous?.id) {
      await client.query(`INSERT INTO catalog.plan_versions
        (id, plan_id, revision, name, amount_twd, description, benefits, allow_images, allow_voice)
        SELECT $1, $2, COALESCE(max(revision),0)+1, $3, $4, $5, $6, $7, $8 FROM catalog.plan_versions WHERE plan_id=$2`,
      [version, planId, plan.name, plan.amountTwd, plan.description, plan.benefits, images, voice]);
    }
  }

  if (!changes.length) return { ...current, changed: false };
  await client.query('INSERT INTO catalog.publication_log (actor_id, creator_id, changes) VALUES ($1, $2, $3)',
    [actor, creatorId, changes]);
  const saved = await workspace(client, creatorId);
  if (!saved) throw new Error('Missing published workspace');
  return { ...saved, changed: true };
}
