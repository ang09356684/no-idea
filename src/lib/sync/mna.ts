import { readRawJson } from "@/lib/data";
import { parseDateRange, taipeiToday } from "@/lib/dates";
import { decodeEntities } from "@/lib/html";
import { stablePlaceId } from "@/lib/placeId";
import { fetchText } from "@/lib/sync/http";
import { syncSource } from "@/lib/sync/source";
import { locateVenue } from "@/lib/sync/venues";
import type { Place, SyncResult } from "@/types";

const LIST_URL = "https://ticket.mna.com.tw/UTK0101_";
const DETAIL_URL = (productId: string) =>
  `https://ticket.mna.com.tw/UTK0201_?PRODUCT_ID=${productId}`;

interface MnaRaw {
  title: string;
  date: string;
  venue: string; // 真實場館（來自詳情頁，必填，不留空/不杜撰）
  imageUrl?: string;
  link: string;
}

const VENUE_KW =
  "(?:國家音樂廳|國家戲劇院|國家歌劇院|小巨蛋|大巨蛋|流行音樂中心|音樂廳|演藝廳|文化中心|展演中心|展演廳|歌劇院|劇院|劇場|體育館|體育場|藝術中心|表演廳|大會堂|會展中心|展覽館)";
const CITY =
  "(?:臺北|台北|新北|桃園|臺中|台中|臺南|台南|高雄|基隆|新竹|宜蘭|花蓮|臺東|台東|嘉義|彰化|雲林|南投|苗栗|屏東)";

// 從詳情頁「節目場次」區塊抓真實場館（CMS 自由文字，標籤會把字拆開，故先去標籤+去空白）。
// 回傳「去重、保留出現順序」的場館清單：同場館不同時間 → 1 筆；巡演不同場館 → 多筆。
function extractVenues(html: string): string[] {
  const decoded = decodeEntities(html);
  const idx = decoded.indexOf("節目場次");
  const seg = (idx >= 0 ? decoded.slice(idx, idx + 1500) : decoded)
    .replace(/<[^>]+>/g, "")
    .replace(/\s+/g, "");
  const re = new RegExp(CITY + "[\\u4e00-\\u9fff]{0,6}?" + VENUE_KW, "g");
  const venues: string[] = [];
  for (const m of seg.matchAll(re)) {
    if (!venues.includes(m[0])) venues.push(m[0]);
  }
  return venues;
}

type MnaListed = Omit<MnaRaw, "venue"> & { productId: string };

// 從列表頁解析 標題/日期/圖片/連結 與 PRODUCT_ID
export function parseMnaList(html: string): MnaListed[] {
  const blockRegex =
    /<a[^>]*href="([^"]*PRODUCT_ID=[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi;
  const listed: MnaListed[] = [];
  const seen = new Set<string>();
  let match;
  while ((match = blockRegex.exec(html)) !== null) {
    const link = match[1];
    const block = match[2];
    const productId = link.match(/PRODUCT_ID=([^&"]+)/)?.[1] ?? "";
    if (!productId || seen.has(productId)) continue;

    const titleMatch = block.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i); // banner anchor 無 h1
    if (!titleMatch) continue;
    const title = decodeEntities(titleMatch[1].replace(/<[^>]*>/g, "")).trim();
    if (!title || title.length < 2) continue;

    seen.add(productId);
    const dateMatch = block.match(/<h2[^>]*>([\s\S]*?)<\/h2>/i);
    const imgMatch = block.match(/background-image:\s*url\(([^)]+)\)/i);
    listed.push({
      productId,
      title,
      date: dateMatch?.[1]?.replace(/<[^>]*>/g, "").trim() ?? "",
      imageUrl: imgMatch?.[1]?.replace(/['"]/g, "").trim(),
      link: link.startsWith("http")
        ? link
        : `https://ticket.mna.com.tw${link}`,
    });
  }
  return listed;
}

// 抓列表頁，再逐筆抓詳情頁取場館（並行）。場館是必要資訊：抓不到就不收錄，不留空/不杜撰。
// 一個節目若橫跨多個不同場館（巡演），每個場館各產生一筆。輸出順序與列表一致。
export function syncMna(): Promise<SyncResult> {
  return syncSource("mna", "performances-mna.json", async () => {
    const listed = parseMnaList(await fetchText(LIST_URL));
    const perEvent = await Promise.all(
      listed.map(async ({ productId, ...event }): Promise<MnaRaw[]> => {
        try {
          const venues = extractVenues(await fetchText(DETAIL_URL(productId)));
          return venues.map((venue) => ({ ...event, venue }));
        } catch {
          return []; // 詳情頁抓取失敗 → 略過該筆
        }
      })
    );
    return perEvent.flat();
  });
}

export function mnaPlaces(today: string = taipeiToday()): Place[] {
  const raw: MnaRaw[] = readRawJson("performances-mna.json");
  return raw.map((item) => ({
    id: stablePlaceId({ source: "mna", name: item.title, sourceUrl: item.link }),
    name: item.title,
    type: "concert" as const,
    source: "mna",
    category: "indoor" as const,
    ...locateVenue(item.venue),
    imageUrl: item.imageUrl,
    sourceUrl: item.link,
    ...parseDateRange(item.date, today),
    goodFor: "both" as const,
  }));
}
