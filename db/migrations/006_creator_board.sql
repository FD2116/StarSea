-- Keep the bundled art untouched so a creator can revert a custom portrait.
ALTER TABLE catalog.creators
  ADD COLUMN board jsonb NOT NULL DEFAULT '[{"kind":"intro","wide":true}]'
    CHECK (jsonb_typeof(board)='array' AND jsonb_array_length(board)<=10),
  ADD COLUMN avatar_id uuid,
  ADD COLUMN avatar bytea,
  ADD CONSTRAINT avatar_pair CHECK ((avatar IS NULL)=(avatar_id IS NULL) AND octet_length(avatar)<=1048576);

CREATE OR REPLACE VIEW catalog.public_creators AS
SELECT c.id, c.slug, c.name, c.name_en, c.title,
       CASE WHEN c.board @> '[{"kind":"intro"}]' THEN c.intro ELSE '' END AS intro,
       c.tags, c.content, c.mood, c.format,
       CASE WHEN c.avatar_id IS NULL THEN c.portrait_url
            ELSE '/v1/creators/' || c.id || '/avatar/' || c.avatar_id END AS portrait_url,
       CASE WHEN c.avatar_id IS NULL THEN c.portrait_x END AS portrait_x, c.theme,
       c.joined_on, c.featured_order, c.sample_member_count,
       (SELECT min(p.amount_twd) FROM catalog.public_plans p WHERE p.creator_id = c.id) AS starting_price_twd,
       c.board
FROM catalog.creators c WHERE c.status='published';

CREATE VIEW catalog.public_avatars AS
SELECT id, avatar_id, avatar FROM catalog.creators
WHERE status='published' AND avatar_id IS NOT NULL;
