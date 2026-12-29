CREATE SCHEMA identity;

CREATE TABLE identity.accounts (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    username text NOT NULL UNIQUE CHECK (username = lower(username)),
    display_name text NOT NULL,
    password_hash text NOT NULL,
    role text NOT NULL CHECK (role IN ('fan', 'creator', 'admin')),
    creator_id uuid REFERENCES catalog.creators(id),
    enabled boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT now(),
    CHECK ((role = 'creator') = (creator_id IS NOT NULL))
);

CREATE TABLE identity.sessions (
    token_hash text PRIMARY KEY,
    account_id uuid NOT NULL REFERENCES identity.accounts(id) ON DELETE CASCADE,
    expires_at timestamptz NOT NULL
);
CREATE INDEX sessions_expiry ON identity.sessions (expires_at);
CREATE INDEX sessions_account ON identity.sessions (account_id);

CREATE TABLE catalog.publication_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    actor_id uuid NOT NULL REFERENCES identity.accounts(id),
    creator_id uuid NOT NULL REFERENCES catalog.creators(id),
    published_at timestamptz NOT NULL DEFAULT now(),
    changes text[] NOT NULL CHECK (cardinality(changes) > 0)
);
CREATE INDEX publications_recent ON catalog.publication_log (published_at DESC);
