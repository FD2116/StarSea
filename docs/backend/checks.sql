-- StarSea 對帳與訊息可見性範例。只在隔離的測試連線執行。
-- 示意投影，沒有正式帳戶、文字、付款憑證或長期資料表。
-- psql -X -v ON_ERROR_STOP=1 -d starsea_test -f docs/backend/checks.sql
BEGIN;
SET LOCAL TIME ZONE 'Asia/Taipei';
SET LOCAL search_path TO pg_catalog, pg_temp;

CREATE TEMP TABLE demo_window AS
SELECT '2026-04-01 00:00+08'::timestamptz AS starts_at,
       '2026-05-01 00:00+08'::timestamptz AS ends_at;

-- A 訂兩位，B 的本期恰好在報表切點結束，C 提前全退，D 只有上月訂閱。
-- 此範例把續訂狀態凍結在報表切點。正式歷史報表按當時的事件重建。
CREATE TEMP TABLE demo_subscriptions (
    id text PRIMARY KEY,
    fan_id text NOT NULL,
    creator_id text NOT NULL,
    renewal_state text NOT NULL CHECK (renewal_state IN ('on','off')),
    UNIQUE (fan_id, creator_id)
);
INSERT INTO demo_subscriptions VALUES
    ('s1','A','mio','on'), ('s2','A','nagi','off'), ('s3','B','mio','off'),
    ('s4','C','yuzu','off'), ('s5','D','yuzu','off');

-- 這裡從已完成驗證的付款投影開始，charge_ref 是每一筆交易的識別碼。
CREATE TEMP TABLE demo_payments (
    provider text NOT NULL,
    merchant text NOT NULL,
    charge_ref text NOT NULL,
    order_id text NOT NULL,
    subscription_id text NOT NULL REFERENCES demo_subscriptions,
    amount_twd integer NOT NULL CHECK (amount_twd > 0),
    state text NOT NULL CHECK (state IN ('confirmed','pending','failed','simulation')),
    occurred_at timestamptz NOT NULL,
    PRIMARY KEY (provider, merchant, charge_ref),
    UNIQUE (provider, merchant, charge_ref, order_id, subscription_id)
);
INSERT INTO demo_payments VALUES
    ('test','shop','p1','o1','s1',300,'confirmed','2026-04-02 00:00+08'),
    ('test','shop','p2','o2','s2',120,'confirmed','2026-04-10 00:00+08'),
    ('test','shop','p3','o3','s3',150,'confirmed','2026-03-31 16:00+00'),
    ('test','shop','p4','o4','s4',180,'confirmed','2026-04-05 00:00+08'),
    ('test','shop','p5','o5','s5',180,'confirmed','2026-03-01 00:00+08'),
    ('test','shop','p6','o6','s5',180,'failed','2026-04-01 00:00+08'),
    ('test','shop','p7','o7','s5',180,'pending','2026-04-22 00:00+08'),
    ('test','shop','p8','o8','s5',180,'simulation','2026-04-22 01:00+08');

-- 僅對已核實內容相同的結果去重。若金額或訂單不同，正式系統須列差異。
INSERT INTO demo_payments
SELECT p.* FROM demo_payments p CROSS JOIN generate_series(1,3)
WHERE p.charge_ref = 'p1'
ON CONFLICT (provider, merchant, charge_ref) DO NOTHING;

CREATE TEMP TABLE demo_refunds (
    provider text NOT NULL,
    merchant text NOT NULL,
    refund_ref text NOT NULL,
    charge_ref text NOT NULL,
    amount_twd integer NOT NULL CHECK (amount_twd > 0),
    state text NOT NULL CHECK (state IN ('confirmed','pending')),
    occurred_at timestamptz NOT NULL,
    PRIMARY KEY (provider, merchant, refund_ref),
    FOREIGN KEY (provider, merchant, charge_ref) REFERENCES demo_payments
);
INSERT INTO demo_refunds VALUES
    ('test','shop','r1','p4',180,'confirmed','2026-04-07 12:00+08'),
    ('test','shop','r2','p5',60,'confirmed','2026-04-08 12:00+08'),
    ('test','shop','r3','p1',10,'confirmed','2026-04-30 16:00+00'),
    ('test','shop','r4','p2',30,'pending','2026-04-29 12:00+08');

CREATE TEMP TABLE demo_periods (
    provider text NOT NULL,
    merchant text NOT NULL,
    charge_ref text NOT NULL,
    order_id text PRIMARY KEY,
    subscription_id text NOT NULL,
    starts_at timestamptz NOT NULL,
    ends_at timestamptz NOT NULL,
    revoked_at timestamptz,
    CHECK (starts_at < ends_at),
    FOREIGN KEY (provider, merchant, charge_ref, order_id, subscription_id)
        REFERENCES demo_payments (provider, merchant, charge_ref, order_id, subscription_id)
);
-- 範例僅有月初交易，正式起訖按每一張訂單的合約決定。
INSERT INTO demo_periods
SELECT provider, merchant, charge_ref, order_id, subscription_id,
       occurred_at, occurred_at + interval '1 month',
       CASE WHEN charge_ref = 'p4' THEN '2026-04-07 12:00+08'::timestamptz END
FROM demo_payments
WHERE state = 'confirmed';
INSERT INTO demo_periods SELECT * FROM demo_periods WHERE order_id = 'o1'
ON CONFLICT (order_id) DO NOTHING;

CREATE TEMP VIEW demo_coverage AS
SELECT s.id, s.fan_id, s.creator_id, s.renewal_state, p.starts_at,
       least(p.ends_at, coalesce(p.revoked_at,p.ends_at)) AS effective_end
FROM demo_subscriptions s JOIN demo_periods p ON p.subscription_id = s.id;

-- 存量取切點當下，流量用半開區間。收款與退款各自加總，避免一對多 JOIN 放大金額。
CREATE TEMP VIEW demo_overview AS
WITH active AS (
    SELECT DISTINCT c.id, c.fan_id, c.renewal_state
    FROM demo_coverage c CROSS JOIN demo_window w
    WHERE c.starts_at <= w.ends_at AND w.ends_at < c.effective_end
), receipts AS (
    SELECT count(*) AS confirmed_count, coalesce(sum(p.amount_twd),0) AS gross_twd
    FROM demo_payments p CROSS JOIN demo_window w
    WHERE p.state = 'confirmed' AND p.occurred_at >= w.starts_at AND p.occurred_at < w.ends_at
), refunds AS (
    SELECT coalesce(sum(r.amount_twd),0) AS refunds_twd
    FROM demo_refunds r JOIN demo_payments p USING (provider, merchant, charge_ref)
    CROSS JOIN demo_window w
    WHERE p.state = 'confirmed' AND r.state = 'confirmed'
      AND r.occurred_at >= w.starts_at AND r.occurred_at < w.ends_at
)
SELECT (SELECT count(*) FROM active) AS active_subscriptions,
       (SELECT count(DISTINCT fan_id) FROM active) AS unique_paying_fans,
       (SELECT count(*) FROM active WHERE renewal_state = 'off') AS non_renewing,
       confirmed_count, gross_twd, refunds_twd, gross_twd - refunds_twd AS net_twd
FROM receipts CROSS JOIN refunds;

SELECT * FROM demo_overview;

-- 預期留言僅作者可讀，廣播須同時符合發表當時與目前的有效期間。
-- 每次查詢的身份和藝人由測試固定，正式系統只信任伺服器驗證的身份。
CREATE TEMP TABLE demo_messages (
    id integer PRIMARY KEY,
    creator_id text NOT NULL,
    kind text NOT NULL,
    fan_id text,
    published_at timestamptz NOT NULL,
    CHECK ((kind = 'broadcast' AND fan_id IS NULL)
        OR (kind = 'fan_note' AND fan_id IS NOT NULL))
);
INSERT INTO demo_messages VALUES
    (1,'mio','broadcast',NULL,'2026-04-01 09:00+08'),
    (2,'mio','fan_note','A','2026-04-03 12:00+08'),
    (3,'mio','fan_note','B','2026-04-04 12:00+08'),
    (4,'mio','broadcast',NULL,'2026-04-05 09:00+08'),
    (5,'nagi','broadcast',NULL,'2026-04-12 10:00+08'),
    (6,'yuzu','broadcast',NULL,'2026-04-06 09:00+08'),
    (7,'mio','broadcast',NULL,'2026-04-25 09:00+08');

CREATE TEMP TABLE demo_reads (
    id text PRIMARY KEY,
    viewer text NOT NULL,
    creator_id text NOT NULL,
    read_at timestamptz NOT NULL,
    expected_ids integer[] NOT NULL
);
INSERT INTO demo_reads VALUES
    ('a_mio','A','mio','2026-04-15 12:00+08','{2,4}'),
    ('b_mio','B','mio','2026-04-15 12:00+08','{1,3,4}'),
    ('a_nagi','A','nagi','2026-04-15 12:00+08','{5}'),
    ('b_nagi','B','nagi','2026-04-15 12:00+08','{}'),
    ('c_before','C','yuzu','2026-04-07 11:59+08','{6}'),
    ('c_revoked','C','yuzu','2026-04-07 12:00+08','{}'),
    ('b_expired','B','mio','2026-05-01 00:00+08','{}'),
    ('a_cancelled','A','nagi','2026-05-01 00:00+08','{5}');

CREATE TEMP VIEW demo_visibility AS
SELECT r.id, r.expected_ids, ARRAY(
    SELECT m.id FROM demo_messages m
    WHERE m.creator_id = r.creator_id AND m.published_at <= r.read_at
      AND (m.kind = 'broadcast' OR m.fan_id = r.viewer)
      AND EXISTS (
          SELECT 1 FROM demo_coverage c
          WHERE c.fan_id = r.viewer AND c.creator_id = r.creator_id
            AND c.starts_at <= r.read_at AND r.read_at < c.effective_end
      )
      AND EXISTS (
          SELECT 1 FROM demo_coverage c
          WHERE c.fan_id = r.viewer AND c.creator_id = r.creator_id
            AND c.starts_at <= m.published_at AND m.published_at < c.effective_end
      )
    ORDER BY m.published_at, m.id
) AS actual_ids
FROM demo_reads r;
SELECT * FROM demo_visibility ORDER BY id;

DO $verify$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM demo_overview
        WHERE active_subscriptions = 2 AND unique_paying_fans = 1 AND non_renewing = 1
          AND confirmed_count = 4 AND gross_twd = 750 AND refunds_twd = 240 AND net_twd = 510
    ) THEN RAISE EXCEPTION 'Monthly totals differ from the fixture'; END IF;
    IF (SELECT count(*) FROM demo_periods) <> 5
        OR (SELECT count(*) FROM demo_payments) <> 8
    THEN RAISE EXCEPTION 'Duplicate or ineligible payment/period'; END IF;
    IF (SELECT count(*) FROM demo_visibility) <> 8 OR EXISTS (
        SELECT 1 FROM demo_visibility WHERE actual_ids IS DISTINCT FROM expected_ids
    ) THEN RAISE EXCEPTION 'Message visibility differs from the fixture'; END IF;
END
$verify$;

ROLLBACK;
