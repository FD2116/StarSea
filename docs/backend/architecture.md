# 架構決策與授權矩陣

[回建置建議](README.md) · 對應 [Roadmap](../ROADMAP.md) P0.2–P0.4、P1.1–P1.4、P2.1–P2.4、P4.1–P4.3、P5.4。以下 ADR 均為**提案**，待技術、產品與維運共同評審。

## ADR 001　共用 API 與 PostgreSQL

粉絲能否讀訊息取決於付款結果、會員期間、藝人狀態及內容權限。這些判斷應有同一份規則。建議將業務邏輯放在一個模組化後端，背景工作與 API 共用模組。首次部署可共用一個映像檔，分成 HTTP 和 worker 兩個啟動命令。

```mermaid
flowchart TB
  F["粉絲端"] --> G["各入口的同源 /v1 反向代理"]
  C["創作者端"] --> G
  A["獨立管理端 + MFA"] --> G
  G --> API["共用 TypeScript API"]
  ID["託管身份服務"] <--> API
  PAY["支付商"] -->|付款結果| API
  API -->|訂單及交易| PAY
  API -->|查詢與交易| DB[("PostgreSQL")]
  DB -->|待辦事件| W["背景工作程序"]
  W -->|重試與投影結果| DB
  W -->|查單與對帳| PAY
  W --> NOTIFY["Email 或推播"]
  API -->|授權後簽發短效存取| S["私有物件儲存"]
  W -->|檢查與轉檔| S
```

同源代理只轉送該入口需要的路由。金流通知有獨立的伺服器回呼入口。API 仍須逐次驗證入口、身份和資源。公開圖片可走 CDN，私人內容及工作室、後台 API 不共用公開快取。

| 選項 | 星海可得到什麼 | 成本、限制與採用時機 |
| --- | --- | --- |
| **TypeScript API + 託管 PostgreSQL、Auth、Storage** | 延續現有語言，訂單、會員和稽核能共用交易。建議先用 Supabase 作為託管候選，API／worker 單獨部署 | 需自行維護 API、授權和工作程序。先試登入撤銷、管理 MFA、可用區域、連線上限、備份還原與影音流量成本 |
| 瀏覽器直接接託管資料 API | 公開目錄和簡單查詢可快速開始 | 金流回呼、代管、案件取證和報表仍需受控後端。若同時開兩條寫入路徑，得分別維護授權及一致性，初期不採用 |
| 分別採購雲端 PostgreSQL、身份、儲存與佇列 | 可依資料地區、組織採購、備援及既有團隊技能選配 | 需要獨立管理設定、服務身份、日誌和還原。若單一供應商不符資料或商務要求，沿用 API 改接這條路 |

**技術基線。** 新服務先用受支援的 Node.js 24 LTS 驗證，現有展示使用的 20 系列已在 [Node.js 支援表](https://nodejs.org/en/about/previous-releases) 列為 EOL。先在 CI 驗證前端、工作程序和鎖定檔，獨立提交升級。API 候選為 [Fastify 的模組封裝](https://fastify.dev/docs/latest/Reference/Encapsulation/) 搭配 TypeScript。每個模組擁有自己的路由、服務和 SQL。跨模組呼叫公開服務，同一交易傳遞[同一個資料庫連線](https://node-postgres.com/features/transactions)，禁止直接更新其他模組的表。

**成本判斷。** 先估每月活躍帳戶、訊息尖峰、音檔平均大小 × 每月下載次數、原檔及轉檔留存量、資料庫備援等級、Email 量和每筆交易費用。試行用量出來後比較固定服務費與用量費。讀取延遲與查詢計畫顯示瓶頸時再加快取或唯讀副本。工作累積或部署週期影響可靠性時，再考慮獨立佇列或服務。

## ADR 002　保留展示，逐步分開部署

| 建議路徑 | 責任 |
| --- | --- |
| `src/` → `apps/fan`、`apps/creator`、`apps/admin` | 先在原 App 拆開資料取得與畫面狀態，優先獨立管理端。正式建置不包含展示身份選單、假付款和種子 |
| `apps/api`、`apps/worker` | HTTP 驗證與命令、事件處理與排程。worker 有自己的資料庫權限與健康監控 |
| `packages/domain`、`packages/contracts`、`packages/ui` | 只在伺服器使用的領域服務、由 OpenAPI 產生的前端型別與客戶端、共用 UI 分開。前端不得打包伺服器設定 |
| `db/migrations`、`db/fixtures`、`tests/integration` | 有順序的 SQL 遷移、只准在隔離環境匯入的種子、使用真實 PostgreSQL 的整合測試 |

先用 npm workspaces 管理，保留既有 `npm run dev` 及離線展示指令。另用整合模式跑 API，正式建置時若缺少設定就停止。API 失敗要呈現錯誤與重試，禁止退回假資料。

**前端分工。** 導覽、彈窗、翻頁、未送出草稿留在 React。方案、身份、到期日、留言與統計改由可替換的資料存取介面讀取。先實作 `listCreators` 和 `getCreator` 的展示與 HTTP 版本，統一將 ID 視為字串，移除對三個固定 ID 和圖片座標的業務依賴。切換帳戶、代管藝人或登出時，取消舊請求、清除快取與串流，避免上一個身份的資料短暫顯示。

首輪接線要處理三個原型沒有遇過的情況。

1. [分類元件](../../src/DiscoveryFilters.tsx) 的人數讀取同一篩選條件的 `total`，不要使用當頁陣列長度。分類選項後續由目錄維護。
2. [藝人卡片](../../src/ArtistCard.tsx) 和 [Logo](../../src/ArtistLogo.tsx) 目前只辨認三位角色。加一位沒有自訂標誌的測試藝人，驗證以公開肖像與共用標誌顯示，不需要新增程式分支。
3. [方案元件](../../src/MembershipBook.tsx) 會直接讀取選中項目。若沒有在售方案，隱藏翻頁與結帳，顯示暫停新購。比對既有會員使用穩定的 `planId`，下單用 `planVersionId`，舊約資訊則讀本人會員快照。

## ADR 003　身份由服務驗證，權限按資源核准

身份服務負責登入、驗證、復原與第二因素。以供應商和穩定主體 ID 對應內部使用者，Email 變更不改擁有權。每次操作再檢查帳戶狀態、入口、角色、具體權限、藝人委派期限及目標歸屬。採 [OWASP 逐次檢查與預設拒絕原則](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html)。

| 身份 | 可做的事 | 一定要限制的範圍 |
| --- | --- | --- |
| 訪客 | 探索、榜單、公開預覽、在售方案 | 不回傳私人內容、聯絡資料、內部審核或會員清單 |
| 粉絲 | 本人訂單、續訂、偏好、自己的留言與可見廣播 | 身份從 session 取得，對每筆內容再核對會員與藝人。不得傳入其他粉絲 ID |
| 創作者本人 | 本人藝人的方案、內容、收件匣、廣播與統計 | 讀取留言不賦予單獨回覆權。只顯示必要暱稱，不提供付款資料 |
| 受託經營者 | 明確授予的 `profile.write`、`plans.write`、`broadcast.send`、`analytics.read` 等 | 每位藝人分開委派及撤銷。`inbox.read` 單獨授權，未確認告知文案前關閉代讀。禁止自行升權 |
| 平台營運／分析 | 審核資料、查平台彙總 | 審核、暫停、下載分屬不同權限。無權瀏覽聊天室、退款或任意查個資 |
| 案件承辦 | 已指派案件的必要證據、處置與申訴 | 附理由及期限，限制到目標內容，記錄每次調閱，不能開啟整個收件匣 |
| 財務提單／覆核 | 金流、對帳、退款、授權匯出 | 提單與核准者分開。查彙總不等同匯出明細，無內容閱讀權 |
| 權限管理／稽核 | 經覆核授予角色或唯讀查核操作軌跡 | 不能自批。稽核帳戶不得修改紀錄。所有平台人員都要 MFA |

- **登入與撤銷。** 身份服務驗證完成後，API 建立可撤銷的伺服器 session，瀏覽器只拿各站獨立的 `__Host-` Cookie，設 `Secure`、`HttpOnly`、`Path=/` 與合適的 `SameSite`。寫入驗證來源及 CSRF token。登入、升權時輪替，登出立即失效。密碼重設、停權或管理角色變動時撤銷相關 session，關閉串流並通知本人。參照 [Session 管理](https://cheatsheetseries.owasp.org/cheatsheets/Session_Management_Cheat_Sheet.html)與 [CSRF 控制](https://cheatsheetseries.owasp.org/cheatsheets/Cross-Site_Request_Forgery_Prevention_Cheat_Sheet.html)。
- **管理入口。** 另設管理 session，粉絲 session 無法通用。試行值為閒置 15 分鐘、最長 8 小時，退款、授權與匯出要求最近 5 分鐘完成強驗證。復原走身份服務，重設管理 MFA 要雙人覆核並撤銷舊 session。若選 Supabase，需驗證 [MFA 等級](https://supabase.com/docs/guides/auth/auth-mfa) 及目前身份狀態，另訂 [session 期限](https://supabase.com/docs/guides/auth/sessions)。客戶端顯示的角色與舊 token 都不足以證明當前權限。
- **資料庫再設限制。** 關閉不需要的[直接資料 API](https://supabase.com/docs/guides/api/securing-your-api)。遷移、執行、背景工作與報表使用不同角色。含粉絲資料的表優先評估 [PostgreSQL RLS](https://www.postgresql.org/docs/current/ddl-rowsecurity.html)。應用連線不可用表擁有者或 `BYPASSRLS`，在同一交易設定本次身份與 scope，缺少時拒絕，驗證連線重用後不殘留前一人。報表只授權必要檢視。

## ADR 004　以契約控制寫入，以交易記錄事件

採 [OpenAPI 3.1.1](https://spec.openapis.org/oas/v3.1.1.html) 和 `/v1`。回應可加選填欄位，移除、改型或改語意要另開版本並提供過渡期。JSON 採 camelCase，SQL 用 snake_case。金額傳新台幣整元和幣別，時間傳帶時區的 RFC 3339。分頁游標固定查詢範圍與穩定排序，服務端限制頁數、筆數和頻率。

1. 對下單、送訊息、廣播、退款等命令，以「操作者＋動作＋資源＋Idempotency-Key」保存請求摘要與結果。重送相同內容回同一 ID，不同內容回 409。重放前重新驗權。金流另有永久業務唯一鍵。
2. 在一次交易保存狀態、必要稽核及 `outbox` 待處理事件。提交後才送通知、刷新統計或呼叫外部服務。以事件 ID 和消費端名稱去重，限制重試、逾時回收工作、超限轉人工。參考 [Transactional outbox](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html)。
3. 報錯採 [RFC 9457](https://www.rfc-editor.org/rfc/rfc9457.html)，回應含 `code` 和 `requestId`。401 需登入，403 權限或 MFA 不足，404 找不到或不宜透露存在，409 版本衝突，422 業務驗證，429 依 `Retry-After` 重試。資料庫或供應商中斷回可追蹤的暫時錯誤，付款未知時先查單。

## 驗收與維運

- **環境及發布。** 本機、測試、正式分開資料庫、身份租戶、媒體桶、商店、通知與秘密。團隊帳戶持有資產並指定復原人。測試信件只送攔截信箱。CI 先檢查契約、遷移、型別與建置，再驗證真實資料庫及兩個以上獨立瀏覽器情境。先增欄、回填及比對，切換讀取，最後移除舊欄。回滾先還原相容程式和功能開關，不丟棄付款紀錄。
- **試行目標。** 在測試環境先以 50 個並行使用者、連續 10 分鐘量測。一般目錄與會員讀取 p95 低於 400 ms，已驗證付款入庫至開權 p95 小於 10 秒，營運彙總落後不超過 15 分鐘。這是驗收假設，尚無實測。記錄環境、資料量、錯誤率、尖峰和成本再調整。
- **監測。** 用 [OpenTelemetry](https://opentelemetry.io/docs/concepts/signals/) 串接請求、工作與事件。追蹤錯誤、延遲、連線池、未處理回呼、對帳差異及最舊待辦。告警要有值班人和處置紀錄。付款結果不明先停止相關重扣、查單和補記，避免盲目重送。
- **復原。** 交易資料試行目標最多損失 15 分鐘、4 小時內恢復。先確認方案支援[時間點還原](https://www.postgresql.org/docs/current/continuous-archiving.html)，另備份檔案與設定。以 [Supabase 備份說明](https://supabase.com/docs/guides/platform/backups) 為例，資料庫備份只含儲存物件的中繼資料。上線前在隔離環境還原、停用外送、重對金流與媒體、重套刪除清單，測量實際復原時間。
