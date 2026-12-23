import { readRawJson } from "@/lib/data";
import { parseDateRange, taipeiToday } from "@/lib/dates";
import { htmlToText } from "@/lib/html";
import { typeFromCategory } from "@/lib/sync/classify";
import { stablePlaceId } from "@/lib/placeId";
import { fetchText } from "@/lib/sync/http";
import { mapPool } from "@/lib/sync/pool";
import { syncSource } from "@/lib/sync/source";
import { locateVenue, pickSessions } from "@/lib/sync/venues";
import type { Place, SyncResult } from "@/types";

const HOME_URL = "https://ticket.com.tw/";
const DETAIL_URL = (productId: string) =>
  `https://ticket.com.tw/application/UTK02/UTK0201_.aspx?PRODUCT_ID=${productId}`;

interface EraRaw {
  title: string;
  /** 網站分類："音樂類"、"演唱會類"、"舞蹈類"… */
  category: string;
  sessions: { date: string; venue: string }[];
  link: string;
}

// 首頁只有部分活動附標題，輪播圖沒有；一律取 id，標題 / 場次從詳情頁拿
export function parseEraProductIds(html: string): string[] {
  return [...new Set([...html.matchAll(/PRODUCT_ID=([A-Z0-9]+)/gi)].map((m) => m[1]))];
}

export function parseEraDetail(html: string, link: string): EraRaw | null {
  const title = htmlToText(html.match(/<title>([\s\S]*?)<\/title>/i)?.[1] ?? "")
    .replace(/^年代售票\s*\|\s*/, "")
    .trim();
  if (!title) return null;

  const text = htmlToText(html);
  // 場次列表："2027/01/04(一)19:30 衛武營國家藝術文化中心音樂廳 1000 、 800"
  const sessions = [
    ...text.matchAll(/(\d{4}\/\d{2}\/\d{2})\([日一二三四五六]\)\s*\d{2}:\d{2}\s+(\S+)/g),
  ].map(([, date, venue]) => ({ date, venue: venue.replace(/^演出地點[：:]/, "") }));
  return {
    title,
    category: text.match(/首頁 > (\S+)/)?.[1] ?? "",
    sessions,
    link,
  };
}

export function syncEraTicket(): Promise<SyncResult> {
  return syncSource("era-ticket", "performances-era.json", async () => {
    const ids = parseEraProductIds(await fetchText(HOME_URL));
    const items = await mapPool(ids, 6, async (id) => {
      const link = DETAIL_URL(id);
      return fetchText(link).then(
        (html) => parseEraDetail(html, link),
        () => null // 單一詳情頁失敗 → 略過該筆
      );
    });
    return items.filter((item) => item !== null);
  });
}

export function eraTicketPlaces(today: string = taipeiToday()): Place[] {
  const raw: EraRaw[] = readRawJson("performances-era.json");
  return raw.flatMap((item) => {
    const type = typeFromCategory(item.category, item.title);
    const picked = pickSessions(
      item.sessions.map(({ date, venue }) => {
        const day = parseDateRange(date, today).startDate!;
        return { startDate: day, endDate: day, location: locateVenue(venue) };
      }),
      today
    );
    if (!type || !picked) return [];
    return {
      id: stablePlaceId({ source: "era-ticket", name: item.title, sourceUrl: item.link }),
      name: item.title,
      type,
      source: "era-ticket",
      category: "indoor" as const,
      ...picked,
      sourceUrl: item.link,
      goodFor: "both" as const,
    };
  });
}
