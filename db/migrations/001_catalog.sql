-- The runner creates the catalog schema and migration ledger in the same transaction.
CREATE TABLE catalog.creators (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    slug text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(-[a-z0-9]+)*$'),
    name text NOT NULL CHECK (btrim(name) <> ''),
    name_en text NOT NULL CHECK (btrim(name_en) <> ''),
    title text NOT NULL CHECK (btrim(title) <> ''),
    intro text NOT NULL CHECK (btrim(intro) <> ''),
    tags text[] NOT NULL DEFAULT '{}',
    content text[] NOT NULL DEFAULT '{}',
    mood text[] NOT NULL DEFAULT '{}',
    format text[] NOT NULL DEFAULT '{}',
    portrait_url text NOT NULL CHECK (portrait_url ~ '^/assets/[a-zA-Z0-9_.-]+$'),
    portrait_x smallint CHECK (portrait_x BETWEEN 0 AND 100),
    theme text NOT NULL DEFAULT 'lilac' CHECK (theme IN ('lilac', 'sage', 'peach')),
    joined_on date NOT NULL DEFAULT CURRENT_DATE,
    featured_order int NOT NULL DEFAULT 1000,
    sample_member_count int NOT NULL DEFAULT 0 CHECK (sample_member_count >= 0),
    status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'published', 'suspended')),
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX creators_featured ON catalog.creators (featured_order, id) WHERE status = 'published';
CREATE INDEX creators_newest ON catalog.creators (joined_on DESC, id) WHERE status = 'published';

CREATE TABLE catalog.plans (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id uuid NOT NULL REFERENCES catalog.creators(id),
    display_order int NOT NULL CHECK (display_order > 0),
    current_version_id uuid NOT NULL,
    retired_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX active_plan_order ON catalog.plans (creator_id, display_order) WHERE retired_at IS NULL;

CREATE TABLE catalog.plan_versions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    plan_id uuid NOT NULL REFERENCES catalog.plans(id),
    revision int NOT NULL CHECK (revision > 0),
    name text NOT NULL CHECK (btrim(name) <> ''),
    amount_twd int NOT NULL CHECK (amount_twd BETWEEN 1 AND 99999),
    description text NOT NULL CHECK (btrim(description) <> ''),
    benefits text[] NOT NULL CHECK (cardinality(benefits) > 0 AND array_position(benefits, NULL) IS NULL),
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (plan_id, revision),
    UNIQUE (plan_id, id)
);
-- Both rows are created together. An active version cannot be borrowed from another plan.
ALTER TABLE catalog.plans ADD CONSTRAINT current_version_belongs_to_plan
    FOREIGN KEY (id, current_version_id) REFERENCES catalog.plan_versions(plan_id, id)
    DEFERRABLE INITIALLY DEFERRED;

CREATE VIEW catalog.public_plans AS
SELECT p.creator_id, p.display_order, v.id, v.plan_id, v.name, v.amount_twd,
       v.description, v.benefits
FROM catalog.plans p
JOIN catalog.plan_versions v ON (v.plan_id, v.id) = (p.id, p.current_version_id)
JOIN catalog.creators c ON c.id = p.creator_id
WHERE p.retired_at IS NULL AND c.status = 'published';

CREATE VIEW catalog.public_creators AS
SELECT c.id, c.slug, c.name, c.name_en, c.title, c.intro,
       c.tags, c.content, c.mood, c.format, c.portrait_url, c.portrait_x, c.theme,
       c.joined_on, c.featured_order, c.sample_member_count,
       (SELECT min(p.amount_twd) FROM catalog.public_plans p WHERE p.creator_id = c.id) AS starting_price_twd
FROM catalog.creators c
WHERE c.status = 'published';
