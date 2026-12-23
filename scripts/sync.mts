/**
 * 獨立 sync 腳本（本機 / CI 共用）。
 *
 * 不需起 Next server：直接呼叫各來源 syncXxx() 重抓資料，再用 combineAllPlaces()
 * 重新產生 data/combined/all-places.json（隨部署出貨的共用 catalog）。
 *
 * 用法：npm run sync
 * 取代原本的 src/app/api/sync/route.ts（已移除），把 SSE 進度改成 CLI 輸出。
 * GitHub Action（.github/workflows/weekly-sync.yml）每週也跑這支。
 */
import { appendFileSync } from "node:fs";
import { syncCulture, syncCultureMusic, syncCultureTheater } from "@/lib/sync/culture";
import { syncHuashan } from "@/lib/sync/huashan";
import { syncSongshan } from "@/lib/sync/songshan";
import { syncTwtc } from "@/lib/sync/twtc";
import { syncNtsec } from "@/lib/sync/ntsec";
import { syncAtmovies } from "@/lib/sync/atmovies";
import { syncTaipeiAttractions } from "@/lib/sync/taipei-attractions";
import { syncTaoyuan } from "@/lib/sync/taoyuan";
import { syncTixcraft } from "@/lib/sync/tixcraft";
import { syncEraTicket } from "@/lib/sync/era-ticket";
import { syncKham } from "@/lib/sync/kham";
import { syncMna } from "@/lib/sync/mna";
import { syncOpentix } from "@/lib/sync/opentix";
import { combineAllPlaces } from "@/lib/combine";
import type { SyncResult } from "@/types";

type Source = { name: string; fn: () => Promise<SyncResult> };

// fetch-based，彼此獨立，可並行
const FAST_SOURCES: Source[] = [
  { name: "culture", fn: syncCulture },
  { name: "culture-music", fn: syncCultureMusic },
  { name: "culture-theater", fn: syncCultureTheater },
  { name: "huashan", fn: syncHuashan },
  { name: "songshan", fn: syncSongshan },
  { name: "twtc", fn: syncTwtc },
  { name: "ntsec", fn: syncNtsec },
  { name: "atmovies", fn: syncAtmovies },
  { name: "taipei-attraction", fn: syncTaipeiAttractions },
  { name: "taoyuan", fn: syncTaoyuan },
  { name: "tixcraft", fn: syncTixcraft },
  { name: "era-ticket", fn: syncEraTicket },
  { name: "kham", fn: syncKham },
  { name: "mna", fn: syncMna },
];

// 較慢，最後單獨跑：opentix 需抓大量詳情頁
const SLOW_SOURCES: Source[] = [
  { name: "opentix", fn: syncOpentix },
];

const TOTAL = FAST_SOURCES.length + SLOW_SOURCES.length;

// 已知會擋 GitHub Actions 機房 IP 的來源：失敗只警告，不讓 job 變紅。
// 這些來源靠本機 `npm run sync` 更新。
const CI_BLOCKED = new Set(["tixcraft"]);

const inCI = process.env.GITHUB_ACTIONS === "true";

// 單一來源失敗不影響其他來源（各 syncXxx 內部已 try/catch、不覆寫既有 raw）
async function runSource({ name, fn }: Source): Promise<SyncResult> {
  const t0 = Date.now();
  const r = await fn();
  const ms = Date.now() - t0;
  if (r.status === "success") {
    console.log(`[sync] ✔ ${name}: ${r.count} items (${ms}ms)`);
  } else {
    console.error(`[sync] ✗ ${name}: ${r.error} (${ms}ms)`);
  }
  return r;
}

async function main(): Promise<void> {
  console.log(`[sync] start: ${TOTAL} sources`);

  // fast 來源並行，slow 來源序列（避免資源衝突）
  const results = await Promise.all(FAST_SOURCES.map(runSource));
  for (const src of SLOW_SOURCES) {
    results.push(await runSource(src));
  }

  // 彙整去重 → 寫出 data/combined/all-places.json
  const { places, carried } = combineAllPlaces(results);
  for (const [source, count] of Object.entries(carried)) {
    console.warn(`[sync] ↺ ${source}: 沿用上次的 ${count} 筆`);
  }
  console.log(`[sync] done: combined ${places.length} places → data/combined/all-places.json`);

  reportFailures(results);
}

function reportFailures(results: SyncResult[]): void {
  const failed = results.filter((r) => r.status === "error");
  if (failed.length === 0) return;
  console.error(`[sync] ${failed.length} 個來源失敗: ${failed.map((r) => r.source).join(", ")}`);
  if (!inCI) return;

  for (const r of failed) {
    console.log(`::warning title=sync ${r.source} 失敗::${r.error}`);
  }
  // 資料仍要先 commit，所以這裡不 exit 1，改由 workflow 最後一步依此輸出判定失敗
  const unexpected = failed.filter((r) => !CI_BLOCKED.has(r.source)).map((r) => r.source);
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT, `failed=${unexpected.join(",")}\n`);
  }
}

main().catch((e) => {
  console.error("[sync] fatal:", e);
  process.exit(1);
});
