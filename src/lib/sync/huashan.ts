import { readRawJson } from "@/lib/data";
import { parseDateRange, taipeiToday } from "@/lib/dates";
import { decodeEntities, htmlToText } from "@/lib/html";
import { stablePlaceId } from "@/lib/placeId";
import { fetchText } from "@/lib/sync/http";
import { syncSource } from "@/lib/sync/source";
import type { Place, SyncResult } from "@/types";

const LIST_URL = "https://www.huashan1914.com/exhibition";
const MAX_PAGES = 8;

interface HuashanRaw {
  title: string;
  dateRange: string;
  link: string;
  imageUrl?: string;
}

// 卡片結構：
// <article class="exhi-card"><a href="/exhibition/{slug}">
//   <img src="/_ipx/…/https://files.huashan1914.com/…">
//   <time>2026.12.24 - 2026.12.27</time><h3>標題</h3>
// </a></article>
export function parseHuashan(html: string): HuashanRaw[] {
  const items: HuashanRaw[] = [];
  for (const card of html.split(/<article\b/).slice(1)) {
    const href = card.match(/href="(\/exhibition\/[^"]+)"/)?.[1];
    const title = htmlToText(card.match(/<h3[^>]*>([\s\S]*?)<\/h3>/)?.[1] ?? "");
    if (!href || !title) continue;
    const image = card.match(/\ssrc="[^"]*?(https:\/\/files\.huashan1914\.com\/[^"]+)"/)?.[1];
    items.push({
      title,
      dateRange: card.match(/<time[^>]*>([^<]*)<\/time>/)?.[1]?.trim() ?? "",
      link: new URL(decodeEntities(href), LIST_URL).href,
      imageUrl: image && decodeEntities(image),
    });
  }
  return items;
}

export function syncHuashan(): Promise<SyncResult> {
  return syncSource("huashan", "exhibitions-huashan.json", async () => {
    const byLink = new Map<string, HuashanRaw>();
    for (let page = 1; page <= MAX_PAGES; page++) {
      const before = byLink.size;
      for (const item of parseHuashan(await fetchText(`${LIST_URL}?page=${page}`))) {
        byLink.set(item.link, item);
      }
      if (byLink.size === before) break; // 沒有新項目 = 已到最後一頁
    }
    return [...byLink.values()];
  });
}

export function huashanPlaces(today: string = taipeiToday()): Place[] {
  const raw: HuashanRaw[] = readRawJson("exhibitions-huashan.json");
  return raw.map((item) => ({
    id: stablePlaceId({ source: "huashan", name: item.title, sourceUrl: item.link }),
    name: item.title,
    type: "exhibition" as const,
    source: "huashan",
    category: "indoor" as const,
    address: "臺北市中正區八德路一段1號",
    district: "中正區",
    imageUrl: item.imageUrl,
    sourceUrl: item.link,
    ...parseDateRange(item.dateRange, today),
    goodFor: "both" as const,
  }));
}
