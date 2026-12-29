# 星海 StarSea

VTuber 日常互動與會員關係經營平台的前端展示原型。本倉庫供開發者、產品負責人及平台操作者交接使用，版本為 **v1.0.0 前端原型基線**。

目前可以展示粉絲探索、藝人介紹、會員分級、訂閱與聊天室，以及創作者發布、會員設定與禁忌詞管理。採 React、TypeScript、Vite 開發，所有操作使用瀏覽器記憶體中的示範資料；重新整理會重設。

**此版本尚未串接後端、身份驗證、資料庫、金流或媒體服務。** 畫面中的角色切換、訂閱成功、訊息隔離、通知與營運數字均為原型呈現，不能作為正式營運或安全授權的依據。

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

先安裝 Node.js 與 npm。本交付驗證環境為 Node.js 20.17.0、npm 10.8.3；正式開發與部署環境的支援版本仍需由團隊確認。

在含有本 README 與 `package.json` 的資料夾執行：

```sh
npm ci
npm run dev
```

瀏覽器開啟 <http://127.0.0.1:5173>。開發伺服器預設只綁定本機；5173 被占用時會提示錯誤，請先停止占用服務。

```sh
npm run build
npm run preview
```

`build` 先執行 TypeScript 檢查，再產生 `dist/`；`preview` 預設於 <http://127.0.0.1:4173> 預覽建置結果。目前不需要 `.env`、API Key、帳密或外部服務。直接雙擊 `dist/index.html` 可能受到瀏覽器模組限制，請使用 preview 或下方離線展示匯出。

| 指令 | 用途 |
| --- | --- |
| `npm ci` | 依 `package-lock.json` 安裝相同依賴 |
| `npm run dev` | 啟動本機開發伺服器 |
| `npm run build` | 型別檢查並建置前端 |
| `npm run preview` | 本機預覽 `dist/` |
| `npm run export:preview` | 建置後輸出可雙擊開啟的單檔展示 HTML |
| `npm run test:smoke` | 重建離線展示並執行主要 UI 路徑檢查 |

離線展示預設輸出至 `artifacts/StarSea-preview.html`，將圖片、樣式與程式內嵌。若需要自行指定輸出位置，先執行 build，再使用：

```sh
node scripts/export-preview.mjs ./artifacts/review.html
```

執行 UI 檢查前，需先讓 Playwright 安裝 Chromium：

```sh
npx playwright install chromium
npm run test:smoke
```

也可以設定 `STARSEA_TEST_BROWSER` 環境變數，指向已安裝的 Chrome／Chromium 執行檔。測試會驗證訂閱展示、聊天室訊息、創作者廣播、禁忌詞及重新整理後重設；這些檢查不等於後端、金流或正式資安測試。Linux 執行環境另需備妥 Chromium 系統依賴。

## 產品範圍

| 視角 | 目前可展示內容 |
| --- | --- |
| 粉絲 | 多維分類探索、近期熱度、藝人簡介、會員翻頁方案、訂閱確認／取消／恢復、個人聊天室、文字／圖片／語音樣式附件 |
| 創作者 | 所有會員訊息集中於單一聊天室、對所有會員廣播、發布日常與預覽、禁忌詞、自訂會員分級、工作室示意數據 |
| 平台操作者 | 創作者與交易示意資料、檢舉處理狀態、CSV 匯出等管理畫面 |

創作者以一對多的方式傳送訊息，沒有逐一私訊回覆功能；粉絲視角只呈現自己與創作者的對話。目前這項隔離由同一個前端程式篩選資料，正式系統需另建服務端授權。

三位虛構藝人的會員月費依序為：星野澪 150／300／450 元、森野凪 120／280／520 元、日向柚 180／360／680 元。價格與名稱可在創作者設定中調整，不是固定的商業收費承諾。

探索卡片採圓角矩形、黑白至彩色漸變，以及照片與 Logo 的錯位動畫；首頁主視覺、藝人內頁與排行維持彩色。介面保留玻璃材質、星光互動、捲動背景、行動版排版與減少動態效果偏好。

## 技術與程式入口

本版是一個 Vite App，並非已完成三個獨立部署的應用。頁面使用 hash 導覽：`#discover`、`#rankings`、`#profile`、`#chat`、`#memberships`、`#studio`、`#admin`。個別藝人與工作室分頁仍由記憶體狀態決定，hash 不是完整深連結或身份憑證。

| 檔案／目錄 | 責任 |
| --- | --- |
| `src/App.tsx` | 頁面、示範資料、訂閱／訊息狀態與跨畫面操作 |
| `src/ArtistCard.tsx`、`ArtistLogo.tsx` | 藝人展示與識別動畫 |
| `src/DiscoveryFilters.tsx`、`discoveryData.ts`、`Rankings.tsx` | 分類探索與示範熱度排行 |
| `src/MembershipBook.tsx`、`membership.ts` | 會員翻頁、方案資料與禁忌詞比對 |
| `src/CreatorChat.tsx`、`MessageComposer.tsx`、`MessageContent.tsx` | 訊息串、附件編輯與呈現 |
| `src/CreatorSettings.tsx` | 禁忌詞與會員分級編輯 |
| `src/GlassSelect.tsx`、`Atmosphere.tsx`、`*.css` | 選單、背景、版面及互動樣式 |
| `public/` | favicon 與原創示範角色圖 |
| `scripts/` | 可攜式展示匯出與 UI 冒煙測試 |
| `docs/` | 開發／操作文件、Roadmap、Word 原件與 HTML 簡報 |

主要依賴版本：React 18.3.1、TypeScript 5.7.3、Vite 6.1.0、Lucide React 0.468.0；Playwright 1.56.1 用於檢查。這裡記錄的是交付版本，不代表已完成依賴安全稽核或正式技術選型。

## 目前進度與下一階段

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
