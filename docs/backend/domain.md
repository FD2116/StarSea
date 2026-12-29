# 從訂單、會員權益到聊天室

[回建置建議](README.md) · [首批 API](openapi.yaml) · [指標驗算](operations.md) · 對應 [Roadmap](../ROADMAP.md) P1.4、P2.4、P3.1–P3.3、P4.1–P4.2。以下是待評審的邏輯模型，實作時分批建立遷移。

## ADR 005　分開記錄購買、續訂與本期權益

同一位粉絲可以訂多位創作者。一個「粉絲 × 創作者」組合保留一個長期訂閱識別碼，重新加入產生新的合約與期間。一次金流合約可能涵蓋多期。每期在星海有獨立應收訂單，可以有多次付款嘗試。已付款的一期才會產生可用的權益區間。

```mermaid
erDiagram
    USERS ||--o{ CREATOR_GRANTS : receives
    CREATORS ||--o{ CREATOR_GRANTS : scopes
    CREATORS ||--o{ PLANS : offers
    PLANS ||--|{ PLAN_VERSIONS : versions
    USERS ||--o{ SUBSCRIPTIONS : holds
    CREATORS ||--o{ SUBSCRIPTIONS : serves
    SUBSCRIPTIONS ||--o{ BILLING_AGREEMENTS : authorizes
    SUBSCRIPTIONS ||--o{ ORDERS : bills
    BILLING_AGREEMENTS o|--o{ ORDERS : schedules
    PLAN_VERSIONS ||--o{ ORDERS : prices
    ORDERS ||--o{ PAYMENTS : attempts
    PAYMENTS ||--o{ REFUNDS : reverses
    ORDERS ||--o| ENTITLEMENT_PERIODS : grants
    SUBSCRIPTIONS ||--o{ ENTITLEMENT_PERIODS : covers
```

**資料約束草案。** 主要實體採獨立 UUID，時間用 `timestamptz`。交易根表保留 `creator_id`，以複合外鍵確保同屬一位創作者。可變的展示暱稱、藝名、`mio` 等網址代稱都不當授權鍵。

| 責任 | 主要資料與約束 |
| --- | --- |
| 身份與委派 | `users`、`identities(issuer, subject, user_id)`、`sessions`、`roles`、`permissions`、`role_permissions`、`platform_grants`、`creator_grants(user_id, creator_id, role_id, valid_from, valid_until, revoked_at)`。身份來源與主體組合唯一，平台與藝人權限分開 |
| 目錄 | `creators(id, slug, status, joined_at, revision)`、`profile_versions`、`tags(dimension, name)`、`creator_tags`。網址代稱唯一，審核指向特定版本。已核准資料繼續公開到新版本通過 |
| 方案 | `plans(id, creator_id, normalized_name, current_version_id, retired_at)`、`plan_versions(plan_id, revision, name, amount_twd, description, benefits, rights)`。版本不可改，展示權益文字與可執行權限碼分開。每位創作者的在售名稱用[部分唯一索引](https://www.postgresql.org/docs/current/indexes-partial.html)防重 |
| 訂閱 | `subscriptions(id, fan_id, creator_id, renewal_state, next_version_id, revision)` 唯一鍵 `(fan_id, creator_id)`。`billing_agreements` 記商店、外部合約號、授權版本、計費錨點、終止與下次預計扣款。`subscription_events` 留續訂意願歷史 |
| 應收與付款 | `orders(subscription_id, cycle_id, plan_version_id, amount_twd, currency, terms_version, accepted_at, status)` 保存快照。同一期只允許一張生效應收單。`payments` 逐筆記錄嘗試、供應商交易參照、授權及確認款項時間。`refunds` 分筆記錄申請、批准、確認及外部參照 |
| 付款去重 | `provider_events` 保存來源、類型、商店、去重鍵、驗證結果與處理時間。`payments` 對已識別的 `(provider, merchant, charge_ref)` 唯一。`refunds` 對同商店退款參照唯一。模擬與正式環境分庫 |
| 權益 | `entitlement_periods(subscription_id, order_id, plan_version_id, starts_at, ends_at, revoked_at)`。每個訂單至多一筆，開始早於結束，保留原始區間和撤銷原因。防止同訂閱有效區間重疊 |
| 核對與可靠性 | `idempotency_keys`、`reconciliation_items`、`outbox`、`processed_events`、`audit_log` 分別處理重試、差異、事件、消費去重和稽核。帳務用沖正或退款紀錄，禁止刪除成功款項來改總額 |

**寫入規則。** 儲存方案時以 [PostgreSQL 列鎖](https://www.postgresql.org/docs/current/explicit-locking.html)鎖住創作者資料，檢查版本與剩餘級數。沿用 [CreatorSettings](../../src/CreatorSettings.tsx) 的必填、名稱正規化及整數 1–99,999 元限制，另檢查金流可收範圍。舊方案停售仍保留歷史。若提交的方案版本已更新，下單回 `409 PLAN_CHANGED`，讓使用者看過新價格再確認。

**時間規則。** 區間採 `[start, end)`，到結束時間就失效。有效結束取原結束及撤銷時間較早者。資料庫可用 [GiST 範圍排除限制](https://www.postgresql.org/docs/current/rangetypes.html)搭配 `btree_gist` 阻止重疊，或在同一訂閱列鎖內檢查。無有效長度的沖銷期排除。月費按供應商約定時區、月週期及月底規則具體記錄各期起訖。測試 1 月 31 日、閏年及跨年，不固定加 30 天。

| 事件 | 金流與續訂 | 權益和前端 |
| --- | --- | --- |
| 建單、前端跳轉回來 | 金額由伺服器取方案版本決定。訂單 `pending`，付款未知就查單 | 顯示處理中。回跳頁、按鈕、瀏覽器日期都不能開權 |
| 首購或續期確認 | 經核對的成功款項將該期標記 `paid`，保存供應商合約狀態 | 一期開一次。遲到結果依約定期間補登，不能用到達時間多送一個月 |
| 取消續訂 | `on → stopping → off`，確認外部合約終止後才顯示完成。逾時維持待確認並告警 | 取消當期不縮短已付區間。預估續訂分開顯示待確認額 |
| 恢復或調級 | 只有供應商允許且授權仍有效時才恢復。其餘標為需重新授權。首版換級下期生效，不做期中補差額 | 原區間照舊。無法指定新合約起扣日就等當期結束再購買，事前提示使用者 |
| 續扣失敗、到期 | 記個別失敗和下次處理，未知先查再試。原付款不變 | 試行無寬限。到期即拒絕新存取。排程負責提醒與整理狀態，無權延長期間 |
| 退款、爭議 | 退款申請、批准、送出與確認分開。鎖定原款，待處理加已退不能超額。衝突進人工核對 | 提案為全退確認後撤銷該期剩餘權益，部分退款保留。爭議單獨審查，退款不自動代表終止以後各期 |

帳務有效份數與可操作權限分開。某人在有效期內遭停權仍有付款紀錄，存取判斷另外檢查帳戶、創作者狀態、內容與 scope。停業需停止新購、處理待續扣合約，並交由營運決定存量補償。

## 台灣月訂閱的兩種做法

| 做法 | 官方文件中的能力 | 星海要負責的事 |
| --- | --- | --- |
| **先驗證綠界全方位金流定期定額** | [首期付款通知](https://developers.ecpay.com.tw/2878/) 與[後續各期通知](https://developers.ecpay.com.tw/5631/)分別走 `ReturnURL`、`PeriodReturnURL`。後續每期通知一次。[訂單作業](https://developers.ecpay.com.tw/2900/)提供補授權及終止，終止成功後須重建訂單 | 由供應商排程，適合先驗證固定月費。星海管理合約與各期對應、漏訊補查及重新授權。若必須一鍵恢復或直接改價，此路徑受限 |
| **評估 TapPay 綁卡後由平台排程** | [TapPay 進階功能](https://docs.tappaysdk.com/tutorial/zh/advanced.html)說明可透過綁卡後的交易功能自行決定扣款週期與金額 | 有機會支援彈性換級。平台需管理支付憑證、排程可靠性、同意紀錄、失敗重試、核帳與風險。先確認適用商店及交易條件 |

先用隔離的測試付款介面驗證流程，再用一間商店的測試環境驗證真實格式與查單。兩家都要確認平台／子商店資格、收款主體、手續費、授權與請款時點、退款、分潤和憑證責任。未確認前不承諾自動拆帳。卡號及安全碼交給支付商處理，平台不保存。

### 以綠界為例的付款處理

1. 首次授權與後續扣款各有處理入口。依供應商規格驗證通知、商店、訂單、金額與結果。`SimulatePaid=1` 即使回成功也不能入帳或開權。測試資料驗算與商店模擬通知分開。
2. 先持久記錄有效通知才確認收件，按供應商協定回應。收件成功不表示結算完成。無效通知不套用訂單，記錄不含支付敏感資料的錯誤摘要。
3. 依商店、合約與[各期授權明細](https://developers.ecpay.com.tw/2892/)解析該次交易。`MerchantTradeNo` 可能涵蓋多期，不能單獨用來去重。以每次授權參照（如 `gwsr`）和查單結果核對。無法唯一匹配就列差異。被核准的授權、請款、撥款要分開記錄，按商務規格映射到可開權與可計入收款的事件。
4. 交易內鎖定訂閱及該期訂單，登錄付款、開權、記錄事件並提交。重複交易只處理一次。不同交易真的扣到兩筆時兩筆都要入金流明細，第二筆列待退異常，只開一份權益。遲到失敗不覆蓋成功。先收到退款時暫存待核對，不可讓舊成功通知恢復已撤銷權益。
5. 針對到期未確認的訂單定時查詢，每日另比對商店交易、退款與撥款清單。漏通知走相同去重流程補登，差異保留處理人和證據。補授權的測試環境限制見上述訂單作業，未實測項目另列。

## ADR 006　分開私人留言與全員廣播

```mermaid
erDiagram
    CREATORS ||--o{ MESSAGES : hosts
    USERS ||--o{ MESSAGES : authors
    CREATORS ||--o{ POSTS : publishes
    POSTS o|--o| MESSAGES : announced_by
    POSTS ||--o{ REACTIONS : receives
    USERS ||--o{ REACTIONS : adds
    MESSAGES ||--o{ MESSAGE_MEDIA : includes
    POSTS ||--o{ POST_MEDIA : includes
    MEDIA_ASSETS ||--o{ MESSAGE_MEDIA : links
    MEDIA_ASSETS ||--o{ POST_MEDIA : links
    CREATORS ||--o{ MODERATION_RULES : defines
    USERS ||--o{ NOTIFICATION_PREFERENCES : configures
```

- `messages` 包含 `creator_id`、`actor_user_id`、`kind`、`fan_id`、`post_id`、`body`、`visibility_state`、`created_at`。`fan_note` 必須由本人寫入，`fan_id = actor_user_id` 且無貼文。`broadcast` 必須有藝人發送權，`fan_id` 必須為空，介面不接受指定收件人。禁止創作者逐人私訊。
- 取得粉絲串時先確認目前有效，再合併「本人留言」及「發表時也有權益的該藝人廣播」。中斷後再加入可讀自己曾有權的區間，不補發空窗內容。非會員只取公開預覽。若未來某級有專屬貼文，還須核對對應期間的權益碼。讀取本文和簽發附件都用同一判定。
- 工作室只回傳獲授權藝人的資料。依 `inbox.read` 控制粉絲留言，禁忌詞命中舊留言回遮蔽提示，搜尋也套用相同限制。粉絲留言、廣播與工作室流分別可用 `(creator_id, fan_id, created_at, id)`、廣播部分索引和 `(creator_id, created_at, id)`。先過濾再計數或分頁。
- `posts` 保存草稿、發布／撤回狀態、公開或會員範圍、發布時間與作者。`messages.post_id` 非空時唯一且同藝人。發布日常一次交易寫入貼文及廣播參照，避免複製內文。撤文同時阻止聊天室和檔案存取。`reactions(user_id, post_id)` 唯一，重複喜歡不增加筆數。
- 首版用 HTTP 寫入及游標補讀。後續可用 [SSE](https://developer.mozilla.org/en-US/docs/Web/API/Server-sent_events/Using_server-sent_events) 發送「有更新」訊號，由客戶端重新授權讀取。斷線按已提交事件順序補查、依訊息 ID 去重。續接、到期、撤權和登出時重驗或中止。狀態不含其他粉絲的 ID、內文或人數。
- `moderation_rules` 與詞表依藝人版本化。伺服器沿用 [NFKC、轉小寫及移除空白](../../src/membership.ts)，覆蓋全形與混合空白。聊天室 500、日常 1,000，與畫面一致以 UTF-16 單元計數。首版純文字必填。加入媒體後，聊天可純附件，每類至多一件。命中回 `422 TERM_BLOCKED`，不保存遭拒內文，介面保留草稿與附件。
- `media_assets` 分 `pending → checking → ready / rejected → deleted`。私有暫存區限時上傳，完成後核對物件、擁有者、藝人、格式與大小。圖片沿用 8 MiB 上限，依[檔案上傳指引](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html)檢查內容、解碼、移除中繼資料。音訊的時長、容量及轉檔格式仍待確認。僅 ready 可綁定。依[私有儲存存取方式](https://supabase.com/docs/guides/storage/buckets/fundamentals)限制短效網址不超過剩餘權益。已簽發網址在到期前仍可能有效，需即時撤回時改用逐次授權代理。
- `notification_preferences` 分全域與各藝人，`notification_deliveries(event_id, user_id, channel)` 唯一。背景程序發送前重查目前資格、發布時資格和偏好。只發提示，不把留言內容寫入通知。失敗可重試和追查，工作延遲不阻塞發文。

## 必做整合測試

| 測試情境 | 預期結果 |
| --- | --- |
| 兩人同時改最後一級方案，舊視窗仍按結帳 | 只接受符合版本的修改，始終有在售方案，舊價須重確認 |
| 兩個裝置重送訂單、同回呼重播、查單與回呼同時完成 | 同期不重複開權，相同成功款項只計一次。兩筆不同扣款另列異常 |
| 到期同時送訊息、取消後再申購、退款先於成功到達 | 依伺服器時間及已核實交易決定，無空窗授權或重複續期 |
| 兩粉絲、兩藝人及一位到期代管人同時使用 | 每次 API 回應、搜尋、附件與通知皆只含授權資料。代管人到期後失去存取 |
| 通知寄出後工作程序重啟、撤文後重新整理 | 依事件識別碼去重並核查送達結果，撤文後不再提供本文或新下載網址 |

[SQL 驗算](checks.sql)只驗證部分資料規則。並行交易、登入、供應商、檔案與多裝置仍須在實作後逐項測試。
