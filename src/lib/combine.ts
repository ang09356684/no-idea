import { readCombinedPlaces, writeCombinedJson } from "@/lib/data";
import { isEnded, taipeiToday } from "@/lib/dates";
import { stablePlaceId } from "@/lib/placeId";
import { resolveSource } from "@/lib/sync/carry-over";
import { culturePlaces, cultureMusicPlaces, cultureTheaterPlaces } from "@/lib/sync/culture";
import { huashanPlaces } from "@/lib/sync/huashan";
import { songshanPlaces } from "@/lib/sync/songshan";
import { twtcPlaces } from "@/lib/sync/twtc";
import { ntsecPlaces } from "@/lib/sync/ntsec";
import { atmoviesPlaces } from "@/lib/sync/atmovies";
import { taipeiAttractionPlaces } from "@/lib/sync/taipei-attractions";
import { taoyuanPlaces } from "@/lib/sync/taoyuan";
import { tixcraftPlaces } from "@/lib/sync/tixcraft";
import { eraTicketPlaces } from "@/lib/sync/era-ticket";
import { khamPlaces } from "@/lib/sync/kham";
import { mnaPlaces } from "@/lib/sync/mna";
import { opentixPlaces } from "@/lib/sync/opentix";
import { normalizeDistrict } from "@/lib/districts";
import { normalizeForDedup } from "@/lib/dedup";
import { isServed } from "@/lib/sync/venues";
import type { Place, SyncResult } from "@/types";

// 順序即去重時的優先順序：同名活動以先出現的來源為準
const SOURCES: { source: string; places: (today: string) => Place[] }[] = [
  { source: "culture", places: culturePlaces },
  { source: "huashan", places: huashanPlaces },
  { source: "songshan", places: songshanPlaces },
  { source: "twtc", places: twtcPlaces },
  { source: "ntsec", places: ntsecPlaces },
  { source: "culture-music", places: cultureMusicPlaces },
  { source: "culture-theater", places: cultureTheaterPlaces },
  { source: "tixcraft", places: tixcraftPlaces },
  { source: "era-ticket", places: eraTicketPlaces },
  { source: "kham", places: khamPlaces },
  { source: "mna", places: mnaPlaces },
  { source: "opentix", places: opentixPlaces },
  { source: "atmovies", places: atmoviesPlaces },
  { source: "taipei-attraction", places: taipeiAttractionPlaces },
  { source: "taoyuan", places: taoyuanPlaces },
];
// 注意：餐廳/美食只來自「使用者自己的口袋名單」，存在各使用者的 Firestore，
// 不在共用 catalog 裡；改在 generate 時由 client 帶入合併。

export interface CombineReport {
  places: Place[];
  /** 沿用舊資料的來源與筆數 */
  carried: Record<string, number>;
}

/**
 * 彙整各來源 → 正規化 → 去重 → 寫出 data/combined。
 * 這次同步失敗的來源不讀 raw（CI 上不存在、本機可能是舊的），改沿用上次出貨的資料。
 */
export function combineAllPlaces(
  results: SyncResult[],
  today: string = taipeiToday()
): CombineReport {
  const previous = readCombinedPlaces().map((p) => ({ ...p, id: stablePlaceId(p) }));
  const failed = new Set(
    results.filter((r) => r.status === "error").map((r) => r.source)
  );
  const carried: Record<string, number> = {};

  const all = SOURCES.flatMap(({ source, places }) => {
    const resolved = resolveSource({
      fresh: failed.has(source) ? [] : places(today),
      previous: previous.filter((p) => p.source === source),
      failed: failed.has(source),
      today,
    });
    if (resolved.carried > 0) carried[source] = resolved.carried;
    return resolved.places;
  })
    .filter((p) => !isEnded(p, today) && isServed(p.address))
    .map((p) => ({
      // 跨縣市同名行政區對策 A：統一在此把各來源的 district 正規化成「縣市+區」複合鍵
      ...p,
      district: normalizeDistrict(p.address, p.district),
    }));

  // Deduplicate by normalized name
  const seen = new Set<string>();
  const deduped = all.filter((p) => {
    const key = normalizeForDedup(p.name);
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  // Write separate combined files
  writeCombinedJson(
    "exhibitions.json",
    deduped.filter((p) => p.type === "exhibition")
  );
  writeCombinedJson(
    "concerts.json",
    deduped.filter((p) => p.type === "concert")
  );
  writeCombinedJson(
    "music.json",
    deduped.filter((p) => p.type === "music")
  );
  writeCombinedJson(
    "theater.json",
    deduped.filter((p) => p.type === "theater")
  );
  writeCombinedJson(
    "movies.json",
    deduped.filter((p) => p.type === "movie")
  );
  writeCombinedJson(
    "restaurants.json",
    deduped.filter(
      (p) =>
        p.type === "food"
    )
  );
  writeCombinedJson(
    "attractions.json",
    deduped.filter((p) => p.type === "attraction")
  );
  writeCombinedJson("all-places.json", deduped);

  return { places: deduped, carried };
}
