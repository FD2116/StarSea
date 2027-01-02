-- Existing creator pages inherit a palette from their original artwork.
ALTER TABLE catalog.creators
  ADD COLUMN appearance jsonb NOT NULL DEFAULT '{"palette":"auto","frame":"orbit","glass":"frost"}'
  CHECK (jsonb_typeof(appearance)='object' AND appearance ?& ARRAY['palette','frame','glass']
    AND appearance->>'palette' IN ('auto','lilac','sage','peach','blue')
    AND appearance->>'frame' IN ('orbit','cover')
    AND appearance->>'glass' IN ('frost','clear'));

CREATE OR REPLACE VIEW catalog.public_creators AS
SELECT c.id, c.slug, c.name, c.name_en, c.title,
       CASE WHEN c.board @> '[{"kind":"intro"}]' THEN c.intro ELSE '' END AS intro,
       c.tags, c.content, c.mood, c.format,
       CASE WHEN c.avatar_id IS NULL THEN c.portrait_url
            ELSE '/v1/creators/' || c.id || '/avatar/' || c.avatar_id END AS portrait_url,
       CASE WHEN c.avatar_id IS NULL THEN c.portrait_x END AS portrait_x, c.theme,
       c.joined_on, c.featured_order, c.sample_member_count,
       (SELECT min(p.amount_twd) FROM catalog.public_plans p WHERE p.creator_id = c.id) AS starting_price_twd,
       c.board, c.appearance
FROM catalog.creators c WHERE c.status='published';
