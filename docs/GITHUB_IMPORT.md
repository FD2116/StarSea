# 倉庫匯入與首版提交

這份交付包已將 `README.md`、`package.json`、`src/`、`public/`、`scripts/` 與 `docs/` 放在根目錄。解壓後可直接成為倉庫內容；不要將 ZIP 檔本身當作原始碼上傳，也不要多包一層 `StarSea-GitHub-Starter…/` 目錄。

## 先確認 GitHub 功能差異

- **Import repository**：需要一個已存在、GitHub 可存取的來源 Git 倉庫網址，不能直接輸入本機 ZIP。它會建立新的目的倉庫。
- **Upload files／Git 提交**：適用於本次本機原始碼交付包，以及你已建立的 `FD2116/StarSea`。
- **Use this template**：需要先將來源倉庫的內容提交完成，再由擁有者設定為 Template repository。這個本機 ZIP 尚不是線上的模板倉庫。

上述差異依 [GitHub Importer 官方說明](https://docs.github.com/en/migrations/importing-source-code/using-github-importer/importing-a-repository-with-github-importer)。

## 方式一：網頁上傳

1. 將 `StarSea-GitHub-Starter-v1.0.0.zip` 解壓到一個資料夾。
2. 開啟自己的 [FD2116/StarSea](https://github.com/FD2116/StarSea)。若改用別的倉庫，選擇相應位置。
3. 選 **Add file → Upload files**；空倉庫可用頁面提供的上傳既有檔案入口。
4. 上傳解壓後的根目錄內容，包括 `src/`、`public/`、`scripts/`、`docs/`、`.gitignore` 與 `.gitattributes`。確認根目錄直接看得到 `package.json`。
5. 既有 README 可由這版交接 README 更新。建立新分支並提交，例如 `Import StarSea frontend prototype v1.0.0`，檢查差異後合併。

GitHub 網頁目前每次可上傳至多 100 個檔案，單檔上限 25 MiB；這份乾淨交付包低於這些限制。瀏覽器可能漏掉隱藏檔，若 `.gitignore` 或 `.gitattributes` 沒有帶入，可另外上傳。詳見 [官方上傳說明](https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository)。

## 方式二：Git 提交（適合後續持續開發）

先安裝 Git，使用擁有該倉庫寫入權限的帳號登入。以下指令保留遠端既有提交歷史，適用於已有初始 README 的倉庫：

```sh
git clone https://github.com/FD2116/StarSea.git
cd StarSea
git switch -c chore/initial-prototype
```

將 ZIP **解壓後的內容**複製進剛 clone 的 `StarSea/` 根目錄，包括兩個隱藏設定檔。此交付包沒有 `.git/`，請保留 clone 自動建立的 `.git/`。若 GitHub 倉庫在此期間已有其他工作，先比較同名檔案的差異再整合。

```sh
npm ci
npm run build
git status
git add .
git diff --cached --stat
git commit -m "Import StarSea frontend prototype v1.0.0"
git push -u origin chore/initial-prototype
```

接著到 GitHub 建立 Pull Request，確認來源檔案、README、Roadmap 與素材皆正確後合併至 `main`。不需要 force push，也不需要刪除既有初始提交。GitHub 認證時使用正常的登入／憑證管理方式，不要把 Token 寫進 README、remote URL 或原始碼。

## 匯入後檢查

- 根目錄有 `README.md`、`package.json`、`package-lock.json`，而非只有 ZIP 或一層額外資料夾。
- 另一位開發者能 clone 後執行 `npm ci`、`npm run build`，並啟動畫面。
- 沒有提交 `node_modules/`、`dist/`、`artifacts/`、`.env` 或個人檔案。
- 決定維護者、授權政策、分支／PR 規則，並依 Roadmap 補上 CI/CD 與環境治理。

完成首版提交後，若希望之後開新倉庫都以此為起點，再到倉庫設定啟用 Template repository；這是後續線上設定，交付包本身不會替你啟用。
