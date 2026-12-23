import { readRawJson } from "@/lib/data";
import { parseDateRange, taipeiToday } from "@/lib/dates";
import { stablePlaceId } from "@/lib/placeId";
import { fetchText } from "@/lib/sync/http";
import { syncSource } from "@/lib/sync/source";
import type { Place, SyncResult } from "@/types";

const URL = "https://www.ntsec.gov.tw/article/list.aspx?a=25";

interface NtsecRaw {
  title: string;
  date?: string;
  location?: string;
  imageUrl?: string;
  link: string;
}

export function parseNtsec(html: string): NtsecRaw[] {
  const items: NtsecRaw[] = [];
  const seen = new Set<string>();

  // Structure:
  // <a href="...article/detail.aspx?a=5462" class="message-item click-cursor">
  //   <div><img src="...ArticleListPic/5462_2.png"><p>2024.07.31</p></div>
  //   <div class="newsMessage-content">《末日學校》特展</div>
  //   <div class="message-annotation">4F 東側展區</div>
  // </a>
  const itemRegex =
    /<a[^>]*href="([^"]*article\/detail\.aspx\?a=(\d+))"[^>]*class="[^"]*message-item[^"]*"[^>]*>[\s\S]*?<\/a>/gi;
  let match;

  while ((match = itemRegex.exec(html)) !== null) {
    const link = match[1];
    const id = match[2];
    if (seen.has(id)) continue;
    seen.add(id);

    const block = match[0];

    const titleMatch = block.match(
      /class="newsMessage-content"[^>]*>([\s\S]*?)<\/div>/i
    );
    const dateMatch = block.match(/<p>(\d{4}\.\d{2}\.\d{2})<\/p>/);
    const imgMatch = block.match(
      /src="([^"]*ArticleListPic[^"]*)"/i
    );
    const locMatch = block.match(
      /class="message-annotation"[^>]*>([^<]*)<\/div>/i
    );

    const title = titleMatch?.[1]?.replace(/<[^>]*>/g, "").trim() ?? "";
    if (!title || title.length < 3) continue;

    items.push({
      title,
      date: dateMatch?.[1],
      location: locMatch?.[1]?.trim(),
      imageUrl: imgMatch?.[1],
      link,
    });
  }

  return items;
}

export function syncNtsec(): Promise<SyncResult> {
  return syncSource("ntsec", "exhibitions-ntsec.json", async () =>
    parseNtsec(await fetchText(URL))
  );
}

// 展期只有部分項目寫在 location 欄（"展期：2026年11月7日至2027年11月14日"）；
// date 欄是公告發布日，不是展期。只出現一個日期時無法判斷起訖，不採用。
function exhibitionPeriod(item: NtsecRaw, today: string) {
  const range = parseDateRange(item.location ?? "", today);
  return range.startDate !== range.endDate ? range : {};
}

export function ntsecPlaces(today: string = taipeiToday()): Place[] {
  const raw: NtsecRaw[] = readRawJson("exhibitions-ntsec.json");
  return raw.map((item) => ({
    id: stablePlaceId({ source: "ntsec", name: item.title, sourceUrl: item.link }),
    name: item.title,
    type: "exhibition" as const,
    source: "ntsec",
    category: "indoor" as const,
    address: "臺北市士林區士商路189號",
    district: "士林區",
    imageUrl: item.imageUrl,
    sourceUrl: item.link,
    ...exhibitionPeriod(item, today),
    goodFor: "both" as const,
  }));
}
