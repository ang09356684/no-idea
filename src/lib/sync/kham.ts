import { readRawJson } from "@/lib/data";
import { htmlToText } from "@/lib/html";
import { stablePlaceId } from "@/lib/placeId";
import { fetchText } from "@/lib/sync/http";
import { mapPool } from "@/lib/sync/pool";
import { syncSource } from "@/lib/sync/source";
import { locateFromText, type Location } from "@/lib/sync/venues";
import type { Place, SyncResult } from "@/types";

const LIST_URL = "https://www.kham.com.tw/application/UTK01/UTK0101_.aspx?Type=1";

interface KhamListed {
  title: string;
  link: string;
}

interface KhamRaw extends KhamListed {
  location: Location;
}

// 同一個 PRODUCT_ID 會出現多次：輪播圖的連結沒有文字，活動列表的才有標題，
// 所以要看完全部連結再取標題，不能遇到第一個就算數。href 單雙引號都有。
export function parseKham(html: string): KhamListed[] {
  const byId = new Map<string, KhamListed>();
  const anchors = html.matchAll(
    /<a\b[^>]*href=["']([^"']*PRODUCT_ID=([A-Z0-9]+)[^"']*)["'][^>]*>([\s\S]*?)<\/a>/gi
  );
  for (const [, href, id, body] of anchors) {
    const title = htmlToText(body);
    if (byId.has(id) || title.length < 2) continue;
    if (/^商品-|系統測試/.test(title)) continue; // 周邊商品、測試商品
    // href 多為相對路徑（../UTK02/...），以列表頁為基底解析；去掉輪播連結尾端的 "#"
    byId.set(id, { title, link: new URL(href.replace(/#$/, ""), LIST_URL).href });
  }
  return [...byId.values()];
}

export function syncKham(): Promise<SyncResult> {
  return syncSource("kham", "performances-kham.json", async () => {
    const listed = parseKham(await fetchText(LIST_URL));
    // 場館沒有結構化欄位，只能從標題與詳情頁內文判斷；詳情頁抓不到就只看標題
    return mapPool(listed, 6, async (item): Promise<KhamRaw> => {
      const body = await fetchText(item.link).then(htmlToText, () => "");
      return { ...item, location: locateFromText(item.title, body) };
    });
  });
}

export function khamPlaces(): Place[] {
  const raw: KhamRaw[] = readRawJson("performances-kham.json");
  return raw.map((item) => ({
    id: stablePlaceId({ source: "kham", name: item.title, sourceUrl: item.link }),
    name: item.title,
    type: /特展|展覽/.test(item.title) ? ("exhibition" as const) : ("concert" as const),
    source: "kham",
    category: "indoor" as const,
    ...item.location,
    sourceUrl: item.link,
    goodFor: "date" as const,
  }));
}
