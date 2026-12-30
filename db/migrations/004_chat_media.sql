-- Fingerprint covers the original attachments, so a retry cannot change an existing message.
ALTER TABLE community.messages
  ADD COLUMN media_fingerprint text CHECK (media_fingerprint ~ '^[0-9a-f]{64}$'),
  DROP CONSTRAINT messages_body_check,
  ADD CONSTRAINT messages_content_check CHECK (
    length(body) <= 500 AND (length(btrim(body)) > 0 OR media_fingerprint IS NOT NULL)
  );

-- Binary content never enters public catalog views or the static frontend directory.
CREATE TABLE community.attachments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  message_id uuid NOT NULL REFERENCES community.messages(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('image','voice')),
  content bytea NOT NULL CHECK (octet_length(content) BETWEEN 1 AND 8388608),
  width int,
  height int,
  duration_ms int,
  UNIQUE (message_id, kind),
  CHECK (
    (kind='image' AND width IS NOT NULL AND width BETWEEN 1 AND 2048
       AND height IS NOT NULL AND height BETWEEN 1 AND 2048 AND duration_ms IS NULL)
    OR (kind='voice' AND duration_ms IS NOT NULL AND duration_ms BETWEEN 250 AND 60000
       AND octet_length(content) <= 1920044 AND width IS NULL AND height IS NULL)
  )
);
