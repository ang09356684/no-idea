# Architecture Guide

> AI assistant 快速上手文件。目標：不需要讀完所有原始碼，就能知道改什麼、改哪裡。
> 最後更新：2026-12-23

---

## 1. Project Overview

| Item | Value |
|------|-------|
| 名稱 | No Idea（不知道要幹嘛？） |
| 用途 | 台北 / 桃園 / 宜蘭 / 台中的約會、出遊行程建議 |
| Tech Stack | Next.js 16 (App Router) + TypeScript + Tailwind CSS v4，Node 26 |
| 部署 | Vercel，push 到 `master` 自動部署（見 `DEPLOYMENT.md`） |
| 共用資料 | `data/combined/all-places.json`，隨 build 出貨，無資料庫 |
| 使用者資料 | 口袋名單 / 最愛：Firestore `users/{uid}`；未設定 Firebase 時改存 localStorage |
| 語言 | UI 全中文（繁體），程式碼識別字全英文 |

---

## 2. Data Flow（核心概念）

```
外部網站 / API
    ↓  scripts/sync.mts（npm run sync，本機與 weekly-sync 共用）
src/lib/sync/*.ts              ← 每個來源一個模組：抓取 + 解析
    ↓  syncSource() → writeRawJson
data/raw/*.json                ← 各來源原始資料（不進 git）
    ↓  xxxPlaces()
src/lib/combine.ts             ← 沿用失敗來源的舊資料 → 濾掉已結束 / 範圍外 → 正規化 → 去重
    ↓
data/combined/all-places.json  ← 唯一的共用 catalog（進 git）
    ↓  readActivePlaces()      ← 讀取時再濾一次已結束的活動
/api/list、/api/generate、/api/check-favorites → UI
```

使用者的口袋名單不在 catalog 裡：由 client 放進 `/api/generate` 的 body，伺服器合併後回傳，不留存。

### 同步的規則

| 情況 | 行為 | 程式 |
|---|---|---|
| HTTP 非 2xx、逾時 | 5xx / 429 / 逾時重試 2 次，仍失敗就算來源失敗 | `sync/http.ts` |
| 解析到 0 筆 | 算失敗（多半是網站改版），不覆寫 raw | `sync/source.ts` |
| 來源失敗 | 沿用上次出貨的資料，標 `staleSince`，最多 28 天 | `sync/carry-over.ts` |
| 筆數驟減（原本 ≥ 20、新的不到 30%） | 新舊合併，不直接取代 | `sync/carry-over.ts` |
| CI 上有來源失敗 | 先 commit 能用的資料，再讓 job 變紅 | `weekly-sync.yml` |

---

## 3. Directory Structure

```
├── data/
│   ├── raw/                     # sync 寫入，gitignore
│   └── combined/all-places.json # ★ 共用 catalog，勿手動編輯
├── scripts/sync.mts             # sync 進入點：來源清單、並行、失敗回報
├── src/
│   ├── types/index.ts           # ★ Place、GenerateRequest 等型別
│   ├── lib/
│   │   ├── data.ts              # raw / catalog 讀寫
│   │   ├── combine.ts           # raw → catalog（SOURCES 順序 = 去重優先序）
│   │   ├── generate.ts          # 行程產生演算法
│   │   ├── validate.ts          # API 請求、匯入檔的驗證
│   │   ├── placeId.ts           # 由來源網址推導穩定 id（sync 與最愛共用）
│   │   ├── placeTypes.ts        # 類型的標籤、順序、顏色
│   │   ├── districts.ts         # 縣市 / 行政區資料與判斷
│   │   ├── dates.ts             # 台北時區的今天、日期區間解析、是否已結束
│   │   ├── html.ts dedup.ts shuffle.ts
│   │   ├── gmap-parse.ts        # Google Maps 連結 → 名稱 / 地址
│   │   ├── favorites.ts         # useFavorites()
│   │   ├── usePocketList.ts     # usePocketList()
│   │   ├── firebase.ts localStore.ts
│   │   └── sync/                # 各來源模組，加上共用的：
│   │       ├── http.ts source.ts pool.ts carry-over.ts
│   │       ├── venues.ts        # 場館 → 縣市 / 行政區；服務範圍；多場次挑選
│   │       └── classify.ts      # 售票網站分類 → PlaceType
│   ├── components/              # InputForm、BrowseList、PlaceItem、ItineraryCard、
│   │                            # AuthProvider、AuthButton、SignInGate、PaletteSwitcher…
│   └── app/                     # 頁面與 api/
├── tests/                       # node:test，npm test
├── plan/                        # 各次改動的規劃文件
└── .github/workflows/           # ci.yml、weekly-sync.yml
```

---

## 4. Place 的重點欄位

型別定義見 `src/types/index.ts`。

| 欄位 | 說明 |
|---|---|
| `id` | `{來源}-{活動編號}`，跨次同步不變。一律用 `stablePlaceId()` 產生，**不要用流水號** |
| `address` | 真實地址或場館。地點不明時寫 `場地請見售票頁` 之類不含縣市的文字，**不要猜縣市** |
| `district` | 「縣市 + 區」複合鍵（`臺北市大安區`），或 `不限` / `其他` |
| `startDate` / `endDate` | `YYYY-MM-DD`；`endDate` 早於今天就不會出現 |
| `staleSince` | 來源失敗、沿用舊資料的起始日 |

---

## 5. Key Patterns

### Sync 模組

每個 `src/lib/sync/*.ts` 有三部分：

```typescript
export function parseXxx(html: string): XxxRaw[]        // 純函式，可測試
export function syncXxx(): Promise<SyncResult>          // 用 syncSource() 包起抓取
export function xxxPlaces(today?: string): Place[]      // raw → Place[]，供 combine 使用
```

### 行程產生（generate.ts）

1. `readActivePlaces()` 併入口袋名單（同名以 catalog 為準）。
2. 依類型 / 場景 / 排除清單篩選。
3. 嚴格地點篩選：排除確定在其他縣市或行政區的資料；地點不明者只當補充。
4. 依「活動 → 美食 → 活動」組成 2 組、每組 3 個地點。

### UI

- 瀏覽頁一律用 `BrowseList`；類型名稱與顏色一律取自 `placeTypes.ts`。
- 所有元素都有 `dark:` variant。

---

## 6. API Routes

| Method | Path | 用途 |
|--------|------|------|
| POST | `/api/generate` | 產生行程。格式錯誤回 `400 { error: "invalid-request" }` |
| GET | `/api/list?type=xxx` | 按類型列出地點 |
| POST | `/api/check-favorites` | 檢查最愛是否仍在 catalog |
| POST | `/api/pocket-list/parse-gmap` | 解析 Google Maps 連結，只連允許清單內的主機 |

---

## 7. Modification Guide

### 新增一個外部資料來源

1. `src/lib/sync/new-source.ts`：`parseXxx()` + `syncXxx()` + `xxxPlaces()`
2. `src/lib/placeId.ts`：在 `URL_KEYS` 加上從網址取編號的規則
3. `scripts/sync.mts`：加進 `FAST_SOURCES`（要抓很多詳情頁的放 `SLOW_SOURCES`）
4. `src/lib/combine.ts`：加進 `SOURCES`
5. `tests/`：用一小段真實 HTML 測 `parseXxx()`

### 某個來源壞了

看 `[sync] ✗` 的訊息。「0 筆」多半是網站改版：抓一份最新 HTML，修 `parseXxx()`，並更新測試的 HTML。

### 新增一個 PlaceType

1. `src/types/index.ts`：`PlaceType` 與 `GenerateRequest.type`
2. `src/lib/placeTypes.ts`：標籤與顏色（表單、最愛分頁、驗證會自動跟上）
3. `src/app/{new-type}/page.tsx` 與首頁的瀏覽連結

### 新增場館

`src/lib/sync/venues.ts` 的 `VENUES`，由上往下比對，名稱較明確的放前面。
