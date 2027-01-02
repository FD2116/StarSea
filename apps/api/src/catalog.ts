import { z } from 'zod';
import type { Pool } from 'pg';
import { detailSchema, expandedPageSchema, pageSchema } from '../../../shared/catalog.js';

export const filters = z.strictObject({
  q: z.string().trim().max(100).default(''),
  dimension: z.enum(['content', 'mood', 'format']).optional(),
  tag: z.string().trim().min(1).max(60).optional(),
  sort: z.enum(['featured', 'newest']).default('featured'),
  include: z.literal('plans').optional(),
  limit: z.coerce.number().int().min(1).max(100).default(30),
  cursor: z.string().regex(/^[A-Za-z0-9_-]{1,2048}$/).optional(),
}).refine(({ dimension, tag }) => !tag || dimension);
type Filters = z.infer<typeof filters>;
export type Database = Pick<Pool, 'query'>;

function cursorFor(query: Filters, id: string) {
  return Buffer.from(JSON.stringify([query.q, query.dimension, query.tag, query.sort, query.include, id]))
    .toString('base64url');
}

function readCursor(query: Filters) {
  if (!query.cursor) return null;
  try {
    const data = JSON.parse(Buffer.from(query.cursor, 'base64url').toString('utf8'));
    const id = z.uuid().parse(data[5]);
    if (query.cursor === cursorFor(query, id)) return id;
  } catch { /* Reject malformed cursors without exposing parser details. */ }
  return undefined;
}

// Both endpoints read published rows only. SQL values are bound parameters.
// The detail projection is batched into the list when include=plans is requested.
const summary = `c.id, c.slug, c.name, c.name_en AS "nameEn", c.title, c.tags, c.content, c.mood,
  c.format, c.portrait_url AS "portraitUrl", c.portrait_x AS "portraitX", c.theme,
  to_char(c.joined_on, 'YYYY-MM-DD') AS "joinedOn", c.sample_member_count AS "memberCount",
  c.starting_price_twd AS "startingPriceTwd"`;
const extra = `c.appearance, c.board, c.intro, 'demo-v1' AS "termsVersion",
  COALESCE((SELECT jsonb_agg(jsonb_build_object(
    'id', p.id, 'planId', p.plan_id, 'name', p.name, 'amountTwd', p.amount_twd,
    'currency', 'TWD', 'description', p.description, 'benefits', p.benefits,
    'allowImages', p.allow_images, 'allowVoice', p.allow_voice
  ) ORDER BY p.display_order) FROM catalog.public_plans p WHERE p.creator_id = c.id), '[]'::jsonb) AS plans`;

export async function listCreators(db: Database, query: Filters) {
  const afterId = readCursor(query);
  if (afterId === undefined) return null;
  const order = query.sort === 'newest' ? 'joined_on DESC, id' : 'featured_order, id';
  const projection = query.include ? summary + ', ' + extra : summary;
  const { rows: [page] } = await db.query(`
    WITH ordered AS (
      SELECT id, row_number() OVER (ORDER BY ${order}) AS pos
      FROM catalog.public_creators
      WHERE ($1::text = '' OR strpos(lower(concat_ws(' ', name, name_en,
        array_to_string(tags || content || mood || format, ' '))), lower($1)) > 0)
        AND ($3::text IS NULL OR $3 = ANY(CASE $2::text
          WHEN 'content' THEN content WHEN 'mood' THEN mood WHEN 'format' THEN format END))
    ), boundary AS (
      SELECT CASE WHEN $4::uuid IS NULL THEN 0 ELSE (SELECT pos FROM ordered WHERE id = $4) END AS pos
    )
    SELECT (SELECT count(*)::int FROM ordered) AS total, boundary.pos IS NOT NULL AS valid,
      ARRAY(SELECT to_jsonb(entry) FROM (
        SELECT ${projection}
        FROM ordered o JOIN catalog.public_creators c ON c.id = o.id
        WHERE o.pos > boundary.pos ORDER BY o.pos LIMIT $5
      ) entry) AS items FROM boundary`,
  [query.q, query.dimension, query.tag, afterId, query.limit + 1]);
  if (!page.valid) return null;
  const schema = query.include ? expandedPageSchema : pageSchema;
  const result = schema.parse({ items: page.items, total: page.total, nextCursor: null });
  if (result.items.length > query.limit) {
    result.items.pop();
    result.nextCursor = cursorFor(query, result.items[query.limit - 1].id);
  }
  return result;
}

// Keep the editor's intro and fallback portrait out of the public response.
export async function studioDetail(db: Database, id: string) {
  const { rows } = await db.query(`SELECT ${summary}, ${extra},
    raw.intro AS original, raw.portrait_url AS art, raw.portrait_x AS pos
    FROM catalog.public_creators c JOIN catalog.creators raw ON raw.id=c.id WHERE c.id=$1`,[id]);
  if (!rows.length) return null;
  const { original, art, pos, intro:_, appearance, board, plans, termsVersion, ...creator } = rows[0];
  return {detail:detailSchema.parse({creator,intro:original,appearance,board,plans,termsVersion}),
    defaultPortrait:{portraitUrl:art,portraitX:pos}};
}

export async function getCreator(db: Database, id: string) {
  const { rows } = await db.query(`SELECT ${summary}, ${extra} FROM catalog.public_creators c WHERE c.id=$1`, [id]);
  if (!rows.length) return null;
  const { intro, appearance, board, plans, termsVersion, ...creator } = rows[0];
  return detailSchema.parse({ creator, intro, appearance, board, plans, termsVersion });
}
