-- Store upload permissions in the immutable version that the creator published.
ALTER TABLE catalog.plan_versions
    ADD COLUMN allow_images boolean NOT NULL DEFAULT true,
    ADD COLUMN allow_voice boolean NOT NULL DEFAULT true;
CREATE OR REPLACE VIEW catalog.public_plans AS
SELECT p.creator_id, p.display_order, v.id, v.plan_id, v.name, v.amount_twd,
       v.description, v.benefits, v.allow_images, v.allow_voice
FROM catalog.plans p
JOIN catalog.plan_versions v ON (v.plan_id,v.id)=(p.id,p.current_version_id)
JOIN catalog.creators c ON c.id=p.creator_id
WHERE p.retired_at IS NULL AND c.status='published';

-- Only server-issued passes determine the tier. No link to browser checkout state.
ALTER TABLE catalog.plans ADD UNIQUE (creator_id,id);
ALTER TABLE community.passes ADD COLUMN plan_id uuid,
    ADD FOREIGN KEY (creator_id,plan_id) REFERENCES catalog.plans(creator_id,id);
UPDATE community.passes p SET plan_id=(
    SELECT plan_id FROM catalog.public_plans v WHERE v.creator_id=p.creator_id
    ORDER BY CASE WHEN a.username='fan2' THEN -v.display_order ELSE v.display_order END LIMIT 1
) FROM identity.accounts a WHERE p.fan_id=a.id AND a.username IN ('fan','fan2') AND a.role='fan';

ALTER TABLE community.messages
    ADD COLUMN recalled_at timestamptz,
    DROP CONSTRAINT messages_content_check,
    ADD CONSTRAINT messages_content_check CHECK (
        (recalled_at IS NOT NULL AND body='' AND media_fingerprint IS NULL)
        OR (recalled_at IS NULL AND length(body)<=500 AND (length(btrim(body))>0 OR media_fingerprint IS NOT NULL))
    );
CREATE TABLE community.message_preferences (
    account_id uuid REFERENCES identity.accounts(id),
    message_id uuid REFERENCES community.messages(id) ON DELETE CASCADE,
    hidden boolean NOT NULL DEFAULT false,
    saved boolean NOT NULL DEFAULT false,
    PRIMARY KEY (account_id,message_id),
    CHECK (NOT (hidden AND saved))
);
CREATE INDEX recalled_by_creator ON community.messages(creator_id) WHERE recalled_at IS NOT NULL;
ALTER TABLE community.attachments ADD COLUMN peaks smallint[] CHECK (
    peaks IS NULL OR (kind='voice' AND cardinality(peaks)=48)
);
