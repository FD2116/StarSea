# 首版交付檢查

檢查日期：2026-12-28（UTC）。範圍為本次 GitHub Starter 的原始碼、文件、建置與本機瀏覽器展示，不代表正式系統驗收。

## 已完成

| 項目 | 結果 |
| --- | --- |
| 獨立資料夾安裝 | 依鎖定檔執行 `npm ci` 成功，安裝 70 個套件 |
| 型別與建置 | `npm run build` 成功；輸出 Vite 靜態前端 |
| 離線展示 | `npm run export:preview` 成功產生內嵌程式、樣式與圖片的 HTML |
| UI 冒煙檢查 | `npm run test:smoke` 通過，下列操作路徑已驗證 |
| 來源一致性 | 既有 `src/`、`public/`、入口、Vite／TypeScript 設定、素材說明與鎖定檔保留；只新增 npm 指令、調整匯出位置並加入測試／文件 |
| 文件連結 | 本地 Markdown 文件連結可解析 |
| 原 Word | SHA-256 與原始規劃一致；見 ROADMAP |
| 交付內容 | 排除依賴、建置產物、暫存、Git 中繼資料與環境設定；根目錄直接包含 README 與 package.json |
| 來源清單 | 根目錄 `SOURCE_MANIFEST.json` 記錄來源檔案的大小與 SHA-256；清單不對自身計算雜湊 |

UI 檢查涵蓋：會員翻頁與訂閱確認、粉絲留言、創作者同串接收與廣播、圖片／語音樣式附件、跨視角呈現、文字禁忌詞阻擋與草稿保留、重整後重設、390px 視窗無水平溢出，以及離線展示無遠端素材請求與未捕捉 JavaScript 錯誤。

本次環境：Windows、Node.js 20.17.0、npm 10.8.3、Playwright 1.56.1、已安裝的 Chrome（透過 `STARSEA_TEST_BROWSER` 指定）。其他開發機器可安裝 Playwright Chromium 重跑；本次未執行跨瀏覽器或跨作業系統矩陣。

## 驗證界線

現有 UI 檢查在同一個瀏覽器頁面內切換展示視角。它驗證畫面行為，不證明多人同步、後端資料隔離、正式會員權益、金流、Webhook、音訊、雲端上傳、通知或管理授權可用。

本次沒有建立遠端 Git 提交、GitHub CI、環境隔離或正式部署，也沒有完成依賴安全稽核、系統安全測試或 UAT 簽核。Roadmap 的五個 Gate 仍須各自提供正式驗收證據。

原始 HTML 技術盤點與功能簡報保留先前紀錄；其中日期與狀態屬歷史基準。本次交付調整與目前限制，請以 [README](../README.md)、[CURRENT_STATUS](CURRENT_STATUS.md) 與 [ROADMAP](ROADMAP.md) 為準。
