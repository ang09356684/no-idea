# 19 - 安全性升級（依賴漏洞、執行環境、輸入驗證、轉址檢查）

> 功能性 bug 另見 [`plan/20-bug-fixes.md`](20-bug-fixes.md)。
> 盤點日期：2026-12-23，基準 commit `e0cb663`。

## 目標

把 repo 健檢找到的**安全性相關**問題一次處理完：

1. 正式環境依賴的已知漏洞歸零。
2. 執行環境（Node、GitHub Actions）離開已停止支援的版本。
3. 公開 API 不因畸形輸入回 500，也不接受無上限的資料。
4. Google Maps 連結解析不會被轉址帶到允許清單以外的主機。

非目標：

- 不加登入驗證 / rate limit。API 不含個人資料，catalog 本來就公開。
- 不處理 Firestore Rules。已確認規則鎖定 `users/{uid}`，本次不變。

---

## 現況（已驗證）

| # | 問題 | 證據 |
|---|---|---|
| S1 | 正式依賴 13 個漏洞（2 critical / 8 high / 3 moderate），含直接依賴 `next@16.2.2` | `npm audit --omit=dev` |
| S2 | weekly-sync 使用已停止支援的 Node 20；Vercel 亦已不接受以 Node 20 部署 | workflow 設定、Vercel changelog |
| S3 | `/api/generate`、`/api/check-favorites` 收到非 JSON、缺欄位、缺地址的口袋項目時回 500 | production build 實測 |
| S4 | 匯入口袋名單只檢查「是不是陣列」，壞資料會存進 Firestore / localStorage，之後每次產生行程都 500 | 瀏覽器實測 |
| S5 | `/api/pocket-list/parse-gmap` 只檢查使用者貼的第一個網址，`redirect: "follow"` 後不再驗證主機 | 讀碼 |

---

## 架構決策

### 1. 依賴全部升到最新，TypeScript 例外

| 套件 | 舊 | 新 |
|---|---|---|
| next / eslint-config-next | 16.2.2 | 16.5.3 |
| react / react-dom | 19.2.4 | 19.3.1 |
| firebase | 12.15.0 | 13.5.1 |
| eslint | 9.39.4 | 10.17.0 |
| firebase-tools | 15.20.0 | 16.0.1（emulator 需 Java 25+） |
| typescript | 5.9.3 | **6.0.3**（非最新 7.1.2） |

TypeScript 7 會讓 `typescript-eslint` 直接拋錯（peer 範圍 `<6.1.0`），lint 完全不能跑，所以停在 6.0.x。等上游支援再升。

Firebase 13 的 breaking changes 都在 `@firebase/ai`，本專案只用 auth / firestore，不受影響。

### 2. Node 版本以 `package.json` 的 `engines` 為準

設 `"node": "26.x"`（目前 LTS）。Vercel 會以 `engines.node` 覆寫後台設定，部署環境不再取決於看不到的後台選項。workflow 同步用 26。

### 3. 輸入驗證集中在 `src/lib/validate.ts`

- 格式錯誤 → `400 { error: "invalid-request" }`。
- 口袋項目**逐筆**清洗：缺名稱或類型不明就捨棄；缺地址補空字串；只留已知欄位；`sourceUrl` 只收 http(s)。
- 口袋名單、排除清單、id 清單都有筆數上限。
- 匯入頁與 API 共用同一套規則，壞資料在進入儲存前就擋下，並告知使用者略過幾筆。

不引入 zod：要驗證的形狀只有兩種，不值得多一個依賴。

### 4. Google Maps 解析改為手動跟轉址

`redirect: "manual"`，每一跳都用同一份允許清單檢查協定與主機，最多 5 跳。跳出清單就視為解析失敗。

---

## 檔案異動

| 檔案 | 改動 |
|---|---|
| `package.json` / `package-lock.json` | 升級依賴、加 `engines` |
| `.github/workflows/weekly-sync.yml` | Node 26、checkout v7、setup-node v7 |
| `src/lib/validate.ts`（新增） | 請求與口袋項目驗證 |
| `src/app/api/generate/route.ts`、`check-favorites/route.ts` | 使用驗證，錯誤回 400 |
| `src/app/pocket-list/page.tsx` | 匯入前驗證 |
| `src/lib/gmap-parse.ts`、`parse-gmap/route.ts` | 逐跳檢查轉址 |

---

## 驗證方式

- `npm audit --omit=dev` 為 0。
- 單元測試：畸形請求、壞口袋項目、轉址到清單外主機。
- production build 實打 API，確認回 400 而非 500。
- 真實的 `maps.app.goo.gl`、`share.google` 連結仍能解析。

## 結果

完成日期：2026-12-23。S1–S5 全部完成。

| # | 結果 |
|---|---|
| S1 | `npm audit --omit=dev`：13 → 0。完整 audit 剩 7 個 moderate，都來自只在開發時用的 `firebase-tools` |
| S2 | `engines` 指定 26.x，兩支 workflow 同為 Node 26 |
| S3 | 非 JSON、缺欄位回 400；缺地址的口袋項目正常產生行程（production build 實測） |
| S4 | 匯入時壞項目略過並告知筆數；`javascript:` 網址移除（瀏覽器實測） |
| S5 | 轉址到內網、其他網域、非標準埠、`file:` 都不會連線（單元測試）；`maps.app.goo.gl`、`share.google` 各一個真實連結仍能解析 |

登入、最愛、口袋名單以 Firebase emulator 實測通過；真實 Google 帳號登入未在本機測試。
