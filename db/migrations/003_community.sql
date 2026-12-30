CREATE SCHEMA community;

-- The server grants room access separately from the checkout demonstration.
CREATE TABLE community.passes (
    creator_id uuid REFERENCES catalog.creators(id),
    fan_id uuid REFERENCES identity.accounts(id),
    valid_from timestamptz NOT NULL DEFAULT now(),
    valid_until timestamptz,
    enabled boolean NOT NULL DEFAULT true,
    PRIMARY KEY (creator_id, fan_id),
    CHECK (valid_until IS NULL OR valid_until > valid_from)
);

CREATE TABLE community.messages (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    ordinal bigint GENERATED ALWAYS AS IDENTITY UNIQUE,
    creator_id uuid NOT NULL REFERENCES catalog.creators(id),
    sender_id uuid NOT NULL REFERENCES identity.accounts(id),
    audience text NOT NULL CHECK (audience IN ('private','broadcast')),
    client_id uuid NOT NULL,
    body text NOT NULL CHECK (length(btrim(body)) BETWEEN 1 AND 500),
    sent_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (creator_id, sender_id, client_id)
);
CREATE INDEX room_history ON community.messages (creator_id, ordinal DESC);
CREATE INDEX sender_history ON community.messages (creator_id, sender_id, ordinal DESC);
CREATE INDEX broadcast_history ON community.messages (creator_id, ordinal DESC) WHERE audience='broadcast';

CREATE TABLE community.moderation (
    creator_id uuid PRIMARY KEY REFERENCES catalog.creators(id),
    enabled boolean NOT NULL DEFAULT true,
    terms text[] NOT NULL DEFAULT '{}'
);

CREATE TABLE community.campaigns (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id uuid NOT NULL REFERENCES catalog.creators(id),
    title text NOT NULL CHECK (length(btrim(title)) BETWEEN 1 AND 50),
    check_in int NOT NULL CHECK (check_in BETWEEN 1 AND 1000),
    first_message int NOT NULL CHECK (first_message BETWEEN 1 AND 1000),
    started_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    closed_at timestamptz,
    UNIQUE (creator_id, id)
);
CREATE UNIQUE INDEX current_campaign ON community.campaigns(creator_id) WHERE closed_at IS NULL;

CREATE TABLE community.perks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    campaign_id uuid NOT NULL REFERENCES community.campaigns(id),
    label text NOT NULL CHECK (length(btrim(label)) BETWEEN 1 AND 50),
    cost int NOT NULL CHECK (cost BETWEEN 1 AND 100000),
    stock int NOT NULL CHECK (stock BETWEEN 1 AND 10000),
    UNIQUE (campaign_id, label),
    UNIQUE (campaign_id, id)
);

-- Only trusted service integrations may submit verified membership observations.
CREATE TABLE community.membership_events (
    source text NOT NULL CHECK (source IN ('youtube','starsea')),
    event_id text NOT NULL,
    creator_id uuid NOT NULL REFERENCES catalog.creators(id),
    fan_id uuid NOT NULL REFERENCES identity.accounts(id),
    observed_at timestamptz NOT NULL DEFAULT now(),
    PRIMARY KEY (source, creator_id, event_id)
);

CREATE TABLE community.ledger (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    creator_id uuid NOT NULL REFERENCES catalog.creators(id),
    fan_id uuid NOT NULL REFERENCES identity.accounts(id),
    campaign_id uuid,
    perk_id uuid,
    event_key text NOT NULL,
    reason text NOT NULL CHECK (reason IN ('check_in','first_message','redemption','starsea')),
    amount int NOT NULL CHECK (amount <> 0),
    label text NOT NULL,
    created_at timestamptz NOT NULL DEFAULT clock_timestamp(),
    UNIQUE (creator_id, fan_id, event_key),
    UNIQUE (fan_id, perk_id),
    FOREIGN KEY (creator_id, campaign_id) REFERENCES community.campaigns(creator_id, id),
    FOREIGN KEY (campaign_id, perk_id) REFERENCES community.perks(campaign_id, id),
    CHECK ((reason='redemption') = (amount < 0)),
    CHECK ((reason='redemption') = (perk_id IS NOT NULL)),
    CHECK ((reason='starsea') = (campaign_id IS NULL))
);
CREATE INDEX wallet_history ON community.ledger(creator_id,fan_id,created_at DESC);
CREATE INDEX campaign_activity ON community.ledger(campaign_id,perk_id);
CREATE TABLE community.fulfillments (
    redemption_id uuid PRIMARY KEY REFERENCES community.ledger(id),
    actor_id uuid NOT NULL REFERENCES identity.accounts(id),
    fulfilled_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
