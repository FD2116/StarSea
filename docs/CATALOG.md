# 第一階段公開目錄

本階段對應 [Issue #3](https://github.com/FD2116/StarSea/issues/3) 與 [Roadmap](ROADMAP.md) 的開發環境、資料模型與共用 API 工作。這份文件說明公開目錄的讀取。後續新增的登入、工作室發布與管理中心請見[第二階段說明](IDENTITY.md)。

## 在 Windows 重新啟動

已安裝依賴與 PostgreSQL 17 的電腦，在專案根目錄執行一次下列指令並保留終端機。

```powershell
npm.cmd run dev:windows
```

看到兩個網址後，開啟[星海首頁](http://127.0.0.1:5173/)。指令會啟動本機 PostgreSQL、套用尚未執行的遷移、補入缺少的初始創作者，再啟動 API 與 Vite。已有的創作者及方案不會被重設。按 Ctrl+C 可停止兩個 HTTP 服務，資料庫會繼續運作。

```powershell
npm.cmd run db:windows -- status
npm.cmd run db:windows -- stop
```

## 從新環境安裝

建議 Node.js 24 與 npm。在專案根目錄執行 `npm ci`。兩種資料庫啟動方式共用 55432 埠，資料分別儲存，請擇一使用。

### Windows 原生 PostgreSQL

準備 PostgreSQL 17 的 Windows 執行檔與相鄰的 lib、share 目錄。若已有標準安裝，可在 PowerShell 指定執行檔目錄後執行啟動指令。

```powershell
$env:PG_BIN = 'C:\Program Files\PostgreSQL\17\bin'
npm.cmd run dev:windows
```

預設在 `%LOCALAPPDATA%\StarSea\Postgres17` 尋找 `native\bin`，並在同一根目錄下使用 `data` 與 `postgres.log`。需要指定其他位置時，在第一次初始化前設定 `STARSEA_PG_HOME`，選用不含中文的絕對路徑。指令使用獨立資料目錄，不更動既有 Windows 資料庫服務。

### Docker Compose

Docker 引擎運作時，在第一個終端機依序執行下列指令。資料保存在 Compose 的 `pgdata` 卷。

```sh
npm run db:up
npm run db:setup
npm run dev:api
```

第二個終端機執行 `npm run dev`。結束時分別按 Ctrl+C，再用 `npm run db:down` 停止容器並保留資料。Windows 也可將上方 `db:up` 換成 `db:windows`，分開執行兩個開發伺服器以便修改 API。

### 設定與權限

- 啟動資料庫時自動執行本機設定。首次使用會隨機產生 `.starsea/db.env` 與 `.starsea/api.env`，已排除於 Git。請保留這兩個檔案以連回原資料庫，勿將內容放進前端、紀錄或 PR。
- 遷移使用 `MIGRATION_DATABASE_URL` 與本機管理角色。公開目錄以 `DATABASE_URL` 對應的 `starsea_api` 連線，只授予目錄 schema 使用權及兩個公開檢視表的查詢權。第二階段另用 `.starsea/writer.env` 中的 `WRITER_DATABASE_URL` 處理登入和發布。若已設定同名環境變數，會優先使用環境變數。
- 本機資料庫為 `127.0.0.1:55432/starsea_dev`。API 監聽 `127.0.0.1:4310`。Vite 在開發與預覽時代理 `/v1` 與 `/health`，瀏覽器只需使用同源相對路徑。

## 資料模型與查詢

[初始遷移](../db/migrations/001_catalog.sql)將創作者、方案與版本分別存放於 `catalog.creators`、`catalog.plans`、`catalog.plan_versions`。一位創作者可有多個方案。方案的 `current_version_id` 必須指向同一方案的版本。改價時可建立新版本並切換指標，保留過去版本。公開檢視表只呈現已發布的創作者與未下架的現行方案。

`npm run db:migrate` 以交易與鎖套用 SQL，將檔名和校驗值寫入 `catalog.schema_migrations`。後續變更應新增編號遷移，已執行的檔案若被修改會停止。 `npm run db:seed` 依照[初始資料](../db/fixtures/catalog.json)新增整組創作者與方案，遇到既有創作者 UUID 會略過整組。 `db:setup` 依序執行兩者。

| GET 路徑 | 回應 |
| --- | --- |
| [/health/live](http://127.0.0.1:4310/health/live) | API 程序是否能回應 |
| [/health/ready](http://127.0.0.1:4310/health/ready) | 檢查資料庫連線及公開檢視表讀取權，成功回傳 `status: ok` 與 `database: postgresql` |
| [/v1/creators](http://127.0.0.1:4310/v1/creators) | `items`、`total`、`nextCursor`，摘要含最低月費 `startingPriceTwd`，無方案時為 null |
| [/v1/creators?include=plans](http://127.0.0.1:4310/v1/creators?include=plans) | 在同一次查詢帶回簡介、方案陣列與展示條款版本，前端採用此格式 |
| [/v1/creators/{UUID}](http://127.0.0.1:4310/v1/creators/11111111-0000-4000-8000-000000000100) | `creator`、`intro`、`plans`、`termsVersion`，連結以星野澪為例 |

名單支援 `q` 文字搜尋、`dimension=content|mood|format` 搭配單一 `tag`、`sort=featured|newest`、`limit=1..100`（預設 30）。使用 `nextCursor` 作為下一頁的 `cursor` 並保留原篩選、排序與展開參數。前端會讀取所有分頁後進行多選篩選。方案的 `planId` 是固定識別碼，`id` 是版本識別碼，`amountTwd` 為整數新台幣月費。完整欄位見[共用格式](../shared/catalog.ts)。

格式錯誤回傳 400，查無公開資料的單人詳情回傳 404，資料格式異常回傳 500，資料庫無法服務時回傳 503。錯誤附帶 `requestId`。連線失敗時前端顯示重試，不會自動改用離線資料。

## 驗收

從[首頁](http://127.0.0.1:5173/)進入三位創作者的介紹頁，逐一翻閱會員方案，與[同源 API 回應](http://127.0.0.1:5173/v1/creators?include=plans)核對。以下是初始目錄的月費。

| 創作者 | 第一級 | 第二級 | 第三級 |
| --- | ---: | ---: | ---: |
| 星野澪 | 150 | 300 | 450 |
| 森野凪 | 120 | 280 | 520 |
| 日向柚 | 180 | 360 | 680 |

以下檢查使用已初始化的本機範例目錄。先執行 `npx playwright install chromium` 或將 `STARSEA_TEST_BROWSER` 指向 Chrome 執行檔。

- `npm run verify` 在資料庫運作時建置 API 與前端，以獨立的 `starsea_test_*` 暫存資料庫檢查空庫遷移、重跑、權限、分頁、改價與下架。測試結束清理該測試庫。接著以臨時連接埠測試已建置的前後端，最後檢查離線展示。
- `npm run test:catalog` 直接測試已啟動的 5173 網站，逐項比對三份簡介、九個方案的名稱、月費、描述和權益，另模擬 503 重試、沒有方案、空目錄與手機畫面。
- Windows 本機已驗證原生 PostgreSQL 17 重啟後仍保留三位創作者、九個方案，重跑初始化新增零位。Docker 路徑僅檢查 Compose 設定，本機驗收使用原生 PostgreSQL。
