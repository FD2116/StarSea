# 星海 StarSea

VTuber 日常互動與會員關係經營平台。第一階段已將三位創作者的公開資料與九個會員方案接上 PostgreSQL。React 前端透過 Fastify API 讀取目錄，支援探索、藝人介紹與方案翻頁。

第二階段開放本機登入、創作者發布及管理中心。**第三階段已接通即時文字、圖片與語音聊天室，以及每位藝人的活動、任務、累點、兌換和核銷。** 管理者可核對活動數據、開發日誌及[分角色功能盤點](docs/CHAT_MEDIA.md)。訂閱、付款及交易報表仍供展示。

**2027-01-03 更新**　[藝人拼貼板與外觀設定](docs/ARTIST_BOARD.md)新增星空配色、星環或全景、玻璃質感與彈性欄寬，可選活動倒數、星光問答和應援色。

**2027-01-02 更新**　[藝人拼貼板](docs/ARTIST_BOARD.md)可換頭像、改姓名、拖曳並預覽公開模組。[聊天與管理驗收](docs/CHAT_CONTROLS.md)包含訊息收回、收藏、收音測試、分級媒體權限和管理者開發順序。

詳見[本機啟動與公開目錄](docs/CATALOG.md)、[帳號、工作室與管理中心](docs/IDENTITY.md)及[聊天室與活動驗收](docs/COMMUNITY.md)。啟動後從本機 `.starsea/accounts.txt` 取得測試帳密，請勿分享該檔。

## 第一次接手

| 你的任務 | 從這裡開始 |
| --- | --- |
| 安裝與修改產品 | 本頁的啟動方式、目錄與開發規範 |
| 操作展示或做功能驗收 | [操作手冊](docs/OPERATIONS.md) |
| 確認已完成與尚缺工作 | [目前功能與限制](docs/CURRENT_STATUS.md) |
| 對照系統規劃師的 Word | [技術 Roadmap 與 24 項盤點](docs/ROADMAP.md) |
| 規劃後端、資料庫與管理者分析 | [建置順序、架構決策、資料模型與驗算](docs/backend/README.md) |
| 將交付包放進 GitHub | [倉庫匯入與首版提交](docs/GITHUB_IMPORT.md) |
| 對外介紹平台 | [18 頁 HTML 功能簡報](docs/presentations/platform-overview.html)，下載後以瀏覽器開啟 |

## 安裝、啟動與建置

建議使用 Node.js 24、npm 與 PostgreSQL 17。在專案根目錄執行 `npm ci`。Windows 已備妥 PostgreSQL 執行檔時，執行 `npm run dev:windows` 即可啟動資料庫、初始化目錄並啟動 API 與前端。

使用 Docker Compose 時，在第一個終端機執行下列指令，接著另開終端機執行 `npm run dev`。

```sh
npm run db:up
npm run db:setup
npm run dev:api
```

開啟 <http://127.0.0.1:5173> 驗收，或查看[創作者與方案 JSON](http://127.0.0.1:5173/v1/creators?include=plans)。只想展示介面可在安裝套件後直接執行 `npm run dev:demo`。

```sh
npm run build
npm run preview
```

`build` 產生 `apps/api/dist/` 與 `dist/`。`preview` 預設於 <http://127.0.0.1:4173> 預覽前端建置結果，需保持 API 與資料庫運作。可另開終端機用 `npm run start:api` 啟動已建置的 API。

| 指令 | 用途 |
| --- | --- |
| `npm ci` | 依 `package-lock.json` 安裝相同依賴 |
| `npm run dev:windows` | 啟動 Windows 原生 PostgreSQL、目錄 API 與前端 |
| `npm run dev:api`、`npm run dev` | 分別啟動 API 與前端開發伺服器 |
| `npm run build` | 型別檢查並建置 API 與前端 |
| `npm run verify` | 建置、PostgreSQL 整合測試、跨帳號訊息與附件、功能盤點、瀏覽器及離線測試 |
| `npm run preview` | 本機預覽 `dist/` |
| `npm run export:preview` | 建置後輸出可雙擊開啟的單檔展示 HTML |
| `npm run test:smoke` | 重建離線展示並執行主要 UI 路徑檢查 |

離線展示預設輸出至 `artifacts/StarSea-preview.html`，將圖片、樣式、範例目錄與程式內嵌。若需要自行指定輸出位置，先執行 `npm run export:preview`，再使用：

```sh
node scripts/export-preview.mjs ./artifacts/review.html
```

執行 UI 檢查前，需先讓 Playwright 安裝 Chromium：

```sh
npx playwright install chromium
npm run test:smoke
```

也可以設定 `STARSEA_TEST_BROWSER` 環境變數，指向已安裝的 Chrome／Chromium 執行檔。Linux 環境另需 Chromium 系統依賴。`test:smoke` 只檢查離線展示。連接本機 PostgreSQL 後執行 `npm run verify`，會在獨立測試庫驗證登入、發布、聊天室隔離、跨瀏覽器即時更新、點數與福利。

## 產品範圍

| 視角 | 目前可展示內容 |
| --- | --- |
| 粉絲 | 探索、藝人簡介、會員方案、訂閱展示、私人留言、參加藝人活動、兌換與查詢點數 |
| 創作者 | 閱讀粉絲留言、廣播文字、設定禁忌詞與會員分級、管理活動和福利核銷 |
| 平台操作者 | 帳號及方案統計、活動數據、發布紀錄、開發日誌、獨立的營運示範 |

創作者以一對多的方式廣播。伺服器只讓粉絲讀取授權期間自己的留言與藝人廣播。管理者只能看統計。API Demo 支援實際選圖、錄音、試聽與回放。離線版維持示範素材。

三位虛構藝人的會員月費依序為：星野澪 150／300／450 元、森野凪 120／280／520 元、日向柚 180／360／680 元。價格與名稱可在創作者設定中調整，不是固定的商業收費承諾。

探索卡片採圓角矩形、黑白至彩色漸變，以及照片與 Logo 的錯位動畫；首頁主視覺、藝人內頁與排行維持彩色。介面保留玻璃材質、星光互動、捲動背景、行動版排版與減少動態效果偏好。

## 技術與程式入口

三個視角共用一個 Vite App 和目錄 API。頁面使用 hash 導覽 `#discover`、`#rankings`、`#profile`、`#chat`、`#memberships`、`#studio`、`#admin`。個別藝人與工作室分頁仍由記憶體狀態決定。

| 檔案／目錄 | 責任 |
| --- | --- |
| `apps/api/src/`、`shared/catalog.ts` | Fastify 路由、查詢與前後端共用資料格式 |
| `db/`、`compose.yaml` | PostgreSQL 遷移、初始資料、本機資料庫設定 |
| `src/CatalogGate.tsx`、`src/App.tsx` | 目錄載入、重試、頁面與訂閱／訊息展示狀態 |
| `src/ArtistCard.tsx`、`ArtistLogo.tsx` | 藝人展示與識別動畫 |
| `src/DiscoveryFilters.tsx`、`discoveryData.ts`、`Rankings.tsx` | 分類探索與示範熱度排行 |
| `src/MembershipBook.tsx`、`membership.ts` | 會員翻頁、方案資料與禁忌詞比對 |
| `src/LiveRoom.tsx`、`useRoom.ts`、`Activities.tsx` | 即時聊天室、會員任務與福利兌換 |
| `src/ChatMedia.tsx`、`useVoice.ts`、`apps/api/src/chat-media.ts` | 圖片和語音輸入、回放、上傳驗證與授權讀取 |
| `src/FeatureInventory.tsx`、`apps/api/src/inventory.ts` | 管理中心功能盤點、驗收說明與 CSV |
| `apps/api/src/community.ts`、`community-store.ts`、`membership-events.ts` | 聊天室權限、資料交易、事件通知與會員串接入口 |
| `src/CreatorChat.tsx`、`MessageComposer.tsx`、`MessageContent.tsx` | 離線訊息串、附件編輯與呈現 |
| `src/CreatorSettings.tsx` | 禁忌詞與會員分級編輯 |
| `src/GlassSelect.tsx`、`Atmosphere.tsx`、`*.css` | 選單、背景、版面及互動樣式 |
| `public/` | favicon 與原創示範角色圖 |
| `scripts/` | 可攜式展示匯出與 UI 冒煙測試 |
| `docs/` | 開發／操作文件、Roadmap、Word 原件與 HTML 簡報 |

主要依賴版本：React 18.3.1、TypeScript 5.7.3、Vite 6.1.0、Lucide React 0.468.0；Playwright 1.56.1 用於檢查。這裡記錄的是交付版本，不代表已完成依賴安全稽核或正式技術選型。

## v1.0.0 前端原型交付時的進度（歷史基準）

以下為接入目錄前的紀錄。最新實作範圍請見[目前功能與限制](docs/CURRENT_STATUS.md)。

原系統規劃採三端獨立部署、共用核心服務與模組化單體後端。現有成果主要位於前端產品驗證；尚缺身份權限、資料持久化、API、正式訊息與媒體、交易、監控及上線治理。

| Roadmap 階段 | 目前定位 |
| --- | --- |
| Phase 0 基礎與治理 | 已完成首版 GitHub 提交並備妥流程文件；團隊資產、環境、PR／分支治理與 CI/CD 待落實 |
| Phase 1 架構與 IAM | 已提出 [架構與授權矩陣](docs/backend/architecture.md)、[ERD 與訂閱規則](docs/backend/domain.md)、[首批 API 草案](docs/backend/openapi.yaml)，待評審與實作 |
| Phase 2 應用與共用服務 | 單一 App 三種視角可展示；獨立部署、後端與平台服務未建置 |
| Phase 3 核心業務 | 前端互動原型已具備；真實訂閱、支付、訊息與權益流程未完成 |
| Phase 4 安全與營運準備 | 有前端檢查基礎；系統安全、交易測試、UAT 與營運機制待建置 |
| Phase 5 正式上線 | 尚未正式部署或完成上線驗收 |

完整 [Roadmap](docs/ROADMAP.md) 保留原先 24 項盤點及 5 個 Gate，並將本次文件整理列為後續進展。沒有用畫面完成度推算整體百分比，也沒有預設各階段工期。

下一步建議先建立可重現的 PostgreSQL 測試環境與藝人目錄 API，再接通登入、測試訂單、會員權益及訊息。管理端同步建立[可追查的訂閱與收退款指標](docs/backend/operations.md)。以上為設計提案，現有畫面仍使用展示資料。

## 版本維護與交付

依 [開發協作說明](CONTRIBUTING.md) 使用功能分支、可讀的提交紀錄與 PR。`package-lock.json` 應提交；`node_modules/`、`dist/`、`artifacts/`、本機設定與秘密不放入版本控制。本專案已完成首版 GitHub 提交；分支保護與 GitHub Actions 流程仍待建立。

素材來源見 [ASSETS.md](ASSETS.md)。角色與 Logo 為虛構展示素材。專案尚未指定開源授權；將倉庫設為公開不代表已授予其他人使用、改作或散布的開源權利，授權條款由專案擁有者決定。

版本記錄見 [CHANGELOG.md](CHANGELOG.md)；此次交付檢查見 [VERIFICATION.md](docs/VERIFICATION.md)。
