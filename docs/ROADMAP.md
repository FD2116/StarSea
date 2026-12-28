# 技術 Roadmap 與交付盤點

本文件將原技術規劃與既有盤點整合為開發交接資料。原 Word 是規劃依據，並非已執行紀錄；本文也不代表正式驗收。

來源：[StarSea Technical Roadmap v1.0（Word）](reference/StarSea_Technical_Roadmap_v1.0.docx)。該文件標示為 Planning Draft，共 7 章。

## 如何閱讀進度

- 原盤點基準日：2026-12-01；查核範圍為本地原始碼、離線展示與瀏覽器驗證。
- 下方 24 項為該次盤點的歷史基準，沒有把本次倉庫整理回填成系統已完工。
- 歷史分類：6 項部分完成、10 項尚未建置、3 項外部待確認、4 項已有規劃待設計、1 項尚未到驗證階段；沒有完整工作項目的正式驗收紀錄。
- 5 個 Gate 均尚無通過證據。畫面可操作不等於 API、金流、身份授權或上線工作完成，故不換算整體百分比。
- 本次新增：乾淨原始碼交付包、開發／操作文件、可重建展示匯出、可攜式 UI 冒煙測試及匯入指南。P0.3 已開始準備；遠端提交、PR、分支規則與 CI/CD 仍待落實。

## 七章對照

| 原章節 | 在本倉庫中的對照 |
| --- | --- |
| 1. 規劃基準與架構原則 | 以下架構原則；README 與 CURRENT_STATUS 說明目前單一 App 的限制 |
| 2. Implementation Roadmap | 以下 Phase 0–5 的 24 項工作 |
| 3. 核心平台模組 | 以下九個模組與缺口 |
| 4. 交付節點與驗收 | 以下五個 Gate；未正式通過 |
| 5. 風險控制 | 以下風險與執行順序 |
| 6. 技術基線 | 以下候選方案；仍待架構評審 |
| 7. 管理方式 | 以下下一步 Backlog 與 CONTRIBUTING 的版本流程 |

## 架構原則與目前差距

原規劃採粉絲、創作者、管理端三個獨立前端部署，共用核心業務服務；後端初期採模組化單體，透過 API 契約與資料責任劃分模組。

目前是單一 React／Vite App，透過 hash 頁面與展示角色切換三種視角。尚無共用後端、正式登入、角色授權、管理端 MFA、稽核、環境隔離或獨立部署。

`fan.starsea.com`、`creator.starsea.com`、`admin.starsea.com`、`api.starsea.com` 是原規劃的入口示意，不能視為已啟用的服務。入口域名不構成授權邊界，正式系統必須逐請求驗證角色、資源擁有者與 Creator Scope。

## Phase 0–5 歷史盤點

### Phase 0｜平台基礎與資產治理

#### P0.1｜外部狀態待確認

**原需求：** 建立公司/團隊持有之 Domain、DNS、GitHub Organization、Cloud Hosting、Database、Storage、Payment 與 Email Service 帳戶。

**盤點時狀況：** 目前沒有提供組織資產清冊、網域與服務帳戶持有證據。

**待交付：** 確認 Domain、DNS、GitHub Organization、Hosting、DB、Storage、Payment、Email 帳戶由團隊持有，列出管理者與復原方式。

#### P0.2｜外部狀態待確認

**原需求：** 建立 Dev / Staging / Production 環境及資源隔離策略；配置環境變數、Secret 管理與存取權限。

**盤點時狀況：** 本地原型可離線開啟；未提供 Dev／Staging／Production 環境與 Secret 管理證據。

**待交付：** 補環境清冊、資源隔離、設定與秘密保管方式，確認第三方存取權限。

#### P0.3｜尚未建置

**原需求：** 建立 Repository、Branching Strategy、Issue Tracking、Code Review、CI/CD Pipeline 與版本管理規範。

**盤點時狀況：** 已有原始碼、套件鎖定、build 與離線匯出腳本。本地目錄未初始化 Git，未見 CI 工作流程。

**待交付：** 建立組織 Repo、分支／PR／Issue 規範及 CI/CD；若外部已有，補遠端與成功執行紀錄。

#### P0.4｜尚未建置

**原需求：** 建立基礎監控、Log、錯誤追蹤、備份及復原機制的初始規格。

**盤點時狀況：** 沒有監控、Log、錯誤追蹤、備份與復原的交付文件或實作。

**待交付：** 先完成初始規格、責任人、保留政策與復原目標。

### Phase 1｜系統架構與身份權限設計

#### P1.1｜已有規劃、待交付設計

**原需求：** 完成 System Context、Logical Architecture、Deployment Architecture、API Boundary 與核心模組設計。

**盤點時狀況：** Word 已給架構方向；現有程式是單一 React 應用及 UI 元件分工。

**待交付：** 交付 System Context、Logical／Deployment Architecture、API Boundary、模組責任與 ADR，不能以 UI 元件替代後端架構。

#### P1.2｜已有規劃、待交付設計

**原需求：** 定義 User、Role、Permission、Creator Profile、Membership、Resource Ownership 及 Manager Scope 等核心實體與授權模型。

**盤點時狀況：** 有 CreatorId、MembershipTier 等展示型別，尚無完整實體關聯與授權模型。

**待交付：** 補 User／Role／Permission、Creator Ownership、Manager Scope、Subscription／Entitlement 的 ERD 與權限矩陣。

#### P1.3｜已有規劃、待交付設計

**原需求：** 規劃統一 Identity Provider / Authentication、Session Lifecycle、帳號復原、MFA 與 Admin Authentication Policy。

**盤點時狀況：** 切換角色即可進入三個視角，沒有登入、Session、帳號復原或 MFA。

**待交付：** 選定並設計身份服務、Session 生命週期、復原流程與管理端強驗證政策。

#### P1.4｜已有規劃、待交付設計

**原需求：** 制定 API Contract、資料模型、命名規範、錯誤處理、版本策略及資料存取原則。

**盤點時狀況：** 前端 TypeScript 型別與表單驗證已存在，沒有 API 契約、後端錯誤規範、資料遷移與版本策略。

**待交付：** 補 API Specification、資料存取規範與錯誤／版本政策，完成架構評審。

### Phase 2｜三端應用與共用服務骨架

#### P2.1｜部分完成（前端／測試基礎）

**原需求：** 建置 Fan App、Creator Portal、Admin Console 三個獨立前端應用與部署單元。

**盤點時狀況：** Fan／Creator／Admin 畫面均有前端示範，但共用一份 App、bundle 與 hash 導覽。

**待交付：** 拆成或配置三個獨立 App／Deployment，建立共用 UI／Types 與獨立環境設定。

#### P2.2｜尚未建置

**原需求：** 建置共用 Backend / API Layer，採 Modular Monolith，建立模組化服務邊界及共用 API Client / Shared Types。

**盤點時狀況：** 沒有 Backend／API Layer 或 Modular Monolith 服務骨架。

**待交付：** 建立共用後端、模組邊界、持久化責任及 API Client，讓前端不承擔正式授權。

#### P2.3｜部分完成（前端／測試基礎）

**原需求：** 完成登入、帳戶、角色切換或角色識別、Creator Resource Scope、基礎管理功能與必要的 UI / Design System。

**盤點時狀況：** 角色切換、帳戶設定示範、基礎管理畫面與設計系統可操作。

**待交付：** 真正登入、帳戶識別、Creator Resource Scope、Manager Scope 與後端角色授權尚未完成。

#### P2.4｜尚未建置

**原需求：** 整合 PostgreSQL、Object Storage、Media Upload Pipeline、Email / Notification Provider 等平台基礎元件。

**盤點時狀況：** 本機圖片預覽與固定媒體素材可使用，沒有 PostgreSQL、Object Storage、上傳管線或通知服務整合。

**待交付：** 建立 DB Schema／Migration、媒體存取／驗證／儲存管線與 Email／Notification Provider。

### Phase 3｜核心產品功能與交易流程

#### P3.1｜部分完成（前端／測試基礎）

**原需求：** 實作 Creator Profile、內容管理與發布、粉絲探索、會員方案、Subscription Lifecycle（建立、續訂、取消、到期）、權益判定。

**盤點時狀況：** 探索、藝人介紹、分級方案、發布、示範訂閱／變更／取消／恢復已可操作。

**待交付：** 補資料 CRUD、持久化、真正續訂／到期狀態機及伺服器權益判定。藝人 Profile 自助編輯與審核未建置。

#### P3.2｜部分完成（前端／測試基礎）

**原需求：** 實作 Fan–Creator Messaging / Interaction、媒體互動、通知與必要的內容存取控制。

**盤點時狀況：** 創作者一對多、粉絲一對一可見範圍、文字／本機圖片／語音動畫與禁忌詞可示範。

**待交付：** 補跨帳戶訊息服務、訊息持久化、真正音訊／上傳、通知與後端內容存取控制。

#### P3.3｜尚未建置

**原需求：** 整合 Payment Provider、訂單、支付狀態、退款/取消流程、Webhook 驗證、交易冪等性及對帳基礎。

**盤點時狀況：** 只有付款確認示範，沒有真正付款、訂單或交易事件。

**待交付：** 整合支付服務、支付狀態、退款、Webhook 驗證、冪等處理、對帳與異常補償。

#### P3.4｜部分完成（前端／測試基礎）

**原需求：** 建置 Creator Dashboard、訂閱/互動基本分析及 Admin 對應管理流程。

**盤點時狀況：** Creator Dashboard、近期分享、會員／留言數與 Admin 表格已有示範畫面；熱度榜用固定假資料。

**待交付：** 補真實事件收集、訂閱與互動分析、管理後端及審核／退款／處置工作流。

### Phase 4｜安全品質與營運準備

#### P4.1｜尚未建置

**原需求：** 執行權限矩陣測試、跨帳戶/跨 Creator 資源隔離測試、API Security Testing、Session / MFA 測試。

**盤點時狀況：** 前端有可見範圍驗證，但沒有後端可驗證跨帳戶／Creator 隔離、API、Session 或 MFA。

**待交付：** 在真實身份與 API 上建立授權矩陣及越權測試；不能以瀏覽器篩選等同資安隔離。

#### P4.2｜部分完成（前端／測試基礎）

**原需求：** 建立 Unit、Integration、E2E、Regression Testing 與 UAT 測試策略；驗證付款、Webhook、訂閱狀態及內容授權。

**盤點時狀況：** 已有瀏覽器流程回歸、響應式、鍵盤／觸控、減少動態效果及離線檢查。

**待交付：** 補 Unit／Integration 策略、真實 API／支付／Webhook／訂閱／內容授權 E2E，以及正式 UAT 簽核。

#### P4.3｜尚未建置

**原需求：** 導入監控與告警、Audit Log、Rate Limiting、備份復原演練、故障處理流程及安全事件應變規範。

**盤點時狀況：** 尚無正式監控告警、Audit Log、Rate Limiting、備份復原演練與事故處理文件。

**待交付：** 交付可運作的監控／稽核／限流、演練證據與 Runbook。

#### P4.4｜尚未建置

**原需求：** 完成個資/隱私政策、資料保留與刪除政策、內容檢舉/處置流程、管理員操作紀錄及必要法遵評估。

**盤點時狀況：** 沒有提供隱私、資料保留／刪除政策或管理員稽核文件；檢舉目前僅為示範切換。

**待交付：** 補政策與處置流程、操作紀錄及必要法遵評估，再由相關責任人確認。

### Phase 5｜正式上線與持續迭代

#### P5.1｜外部狀態待確認

**原需求：** 執行 Release Readiness Review、Production Deployment、DNS / TLS / CDN 配置與正式環境驗證。

**盤點時狀況：** 交付的是離線 HTML 與本地原始碼；沒有提供正式環境網址、部署與驗證紀錄。

**待交付：** 補 Release Readiness Review、正式部署、DNS／TLS／CDN 設定與驗證證據。

#### P5.2｜尚未建置

**原需求：** 制定上線監控、回滾策略、客服與事件分級、營運回報及平台維運責任分工。

**盤點時狀況：** 沒有上線監控、回滾、客服、事件分級或維運分工的交付文件。

**待交付：** 建立 Release／Rollback Plan、客服與事故責任分工。

#### P5.3｜尚未建置

**原需求：** 依產品指標（Activation、Conversion、Subscription Retention、Engagement、Revenue、Churn）建立分析與改善循環。

**盤點時狀況：** 目前營運數字與排行均為示範資料，沒有真實產品事件與指標資料來源。

**待交付：** 定義並收集 Activation、Conversion、Retention、Engagement、Revenue、Churn，建立可追溯分析。

#### P5.4｜尚未到此驗證階段

**原需求：** 依負載、可靠性、團隊規模與模組耦合度評估進一步擴充、快取、非同步處理或服務拆分。

**盤點時狀況：** 尚無正式負載、可靠性與團隊運作數據可評估服務拆分。

**待交付：** 等正式服務與監控具備後，以證據評估快取、非同步及服務拆分，不列為目前原型完成項。

## 九個核心模組

| 模組 | 目前原型 | 正式交付缺口 |
| --- | --- | --- |
| Identity / IAM | 展示視角切換 | 登入、Session、復原、MFA、角色與資源授權 |
| Creator / Profile | 三位虛構藝人、簡介與分類 | 資料管理、審核、擁有權與發布狀態 |
| Membership / Subscription | 可編輯分級、方案切換、訂閱展示 | 狀態機、續訂／到期、權益判定與持久化 |
| Content / Media | 本地發布與圖片預覽、語音樣式 | 儲存、媒體處理、授權存取與真正錄音播放 |
| Messaging / Interaction | 一對多與一對一的畫面呈現、禁忌詞 | 伺服器訊息、身份隔離、即時傳遞與服務端審核 |
| Payment / Order | 訂閱確認與交易示意 | 支付串接、訂單、簽章驗證、冪等、退款與對帳 |
| Notification | 偏好切換與操作提示 | 實際通知、Email、事件觸發與送達紀錄 |
| Admin / Moderation | 審核、檢舉、CSV 的操作示範 | 真實案件、最小權限、操作稽核與覆核 |
| Analytics / Reporting | 固定樣本數字與熱度排行 | 事件規格、真實資料、指標口徑與報表 |

## 五個驗收 Gate

| Gate | 必須交付的證據 |
| --- | --- |
| Foundation | 組織資產、環境隔離、版本與部署流程、備份策略 |
| Architecture | 經評審的架構、ERD、API、授權矩陣、ADR 與非功能需求 |
| MVP | 三端與會員／內容／互動／支付流程 E2E，及資源隔離驗證 |
| Security & UAT | 安全與 QA 結果、缺陷處置或核准接受、UAT 簽核 |
| Production | 發布、回滾、監控、客服與事件流程、正式環境驗證 |

目前均未正式通過。交付包建置成功與 UI 測試通過，只能作為前端原型的驗證證據。

## 建議接續 Backlog

以下是依相依關係整理的執行順序，不是固定週數，也不是原 Word 新增的驗收承諾。

1. **落地版本與治理**：將交付包提交至團隊倉庫，確認維護者、分支／PR、Issue、建置 CI、環境與資產清冊。驗收以他人能乾淨 clone、安裝、建置，且變更可追溯為準。
2. **收斂正式 MVP**：確認訂閱權益、創作者一對多／粉絲一對一的訊息邊界、方案變價與既有訂閱處理、媒體限制、禁忌詞策略及平台分潤。以可驗收的需求與排除範圍為準。
3. **交付架構與權限設計**：建立 Context／部署圖、ERD、API、IAM 矩陣、Creator Scope 與 ADR。依評審決定三端拆分、Auth 與技術選型。
4. **完成一條真實垂直流程**：登入 → 讀取藝人／方案 → 建立訂閱測試訂單 → 支付測試回呼 → 判定權益 → 發送／讀取訊息；同步實作服務端授權與跨帳戶測試。
5. **補齊品質與上線條件**：擴充交易／退款／到期／通知／媒體流程，再完成安全測試、UAT、監控、備份復原、資料政策與發布演練。

## 技術候選與風險

Word 第 6 章列出 React／Next.js、Node.js／TypeScript API、PostgreSQL、Managed Auth、Object Storage／CDN、雲端代管、台灣適用金流與可觀測性服務，均待架構評審。現有 React／Vite 並不因此必須立即改寫成 Next.js。

維持原規劃的六項風險控制：避免過早微服務化；防止跨 User／Creator 越權；限制管理權限並保留稽核；確保支付與訂閱一致；保護媒體存取；讓關鍵資產由組織持有並具復原方式。

每項 Issue 應寫明負責人、相依工作、交付物與驗收證據。需求、選型、團隊容量與第三方風險確認後，再排 Milestone／Sprint；不直接將 Phase 轉成任意天數。

原 Word SHA-256：`d8aafc282308a47bed2525fd6d0caddafa42218d6b166690bc84648e4cceb580`。
