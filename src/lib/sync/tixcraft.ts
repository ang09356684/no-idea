import { readRawJson } from "@/lib/data";
import { parseDateRange, taipeiToday } from "@/lib/dates";
import { stablePlaceId } from "@/lib/placeId";
import { fetchText } from "@/lib/sync/http";
import { syncSource } from "@/lib/sync/source";
import { locateVenue } from "@/lib/sync/venues";
import type { Place, SyncResult } from "@/types";

const URL = "https://tixcraft.com/activity";

interface TixcraftRaw {
  title: string;
  date: string;
  venue: string;
  imageUrl?: string;
  link: string;
}

export function parseTixcraft(html: string): TixcraftRaw[] {
  const items: TixcraftRaw[] = [];
  const seen = new Set<string>();

  // Structure: <a href="/activity/detail/{id}"> wraps image
  // Then: <div>date</div> <a href="...">title</a> <div>venue</div>
  // Find all activity detail links with surrounding context
  const linkRegex = /href="(\/activity\/detail\/[^"]+)"/gi;
  let match;

  while ((match = linkRegex.exec(html)) !== null) {
    const link = match[1];
    if (seen.has(link)) continue;
    seen.add(link);

    // 這張卡片的範圍：從這個連結到下一個「不同活動」的連結為止，缺欄位時才不會抓到下一張的
    const rest = html.slice(match.index, match.index + 1500);
    const nextCard = [...rest.matchAll(linkRegex)].find((m) => m[1] !== link);
    const context = rest.slice(0, nextCard?.index);

    // Extract image
    const imgMatch = context.match(
      /src="(https:\/\/static\.tixcraft\.com\/images\/activity\/[^"]+)"/
    );

    // Extract title — the text inside <a> that links to the same detail page
    const titleMatch = context.match(
      new RegExp(
        `href="${link.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}"[^>]*>([^<]+)<\\/a>`
      )
    );

    // Extract date
    const dateMatch = context.match(
      /(\d{4}\/\d{2}\/\d{2}[^<]*(?:~[^<]*)?)/
    );

    // Venue: <div class="text-small text-med-light"> 高雄國家體育場(世運主場館) </div>
    const venueMatch = context.match(/class="[^"]*text-med-light[^"]*"[^>]*>([^<]*)</);

    const title = titleMatch?.[1]?.trim() ?? "";
    if (!title || title.length < 3 || title === "Event Info") continue;
    if (/專車|搭車/.test(title + (venueMatch?.[1] ?? ""))) continue; // 接駁車票，不是活動

    items.push({
      title,
      date: dateMatch?.[1]?.trim() ?? "",
      venue: venueMatch?.[1]?.trim() ?? "",
      imageUrl: imgMatch?.[1],
      link: `https://tixcraft.com${link}`,
    });
  }

  return items;
}

export function syncTixcraft(): Promise<SyncResult> {
  return syncSource("tixcraft", "performances-tixcraft.json", async () =>
    parseTixcraft(await fetchText(URL))
  );
}

export function tixcraftPlaces(today: string = taipeiToday()): Place[] {
  const raw: TixcraftRaw[] = readRawJson("performances-tixcraft.json");
  return raw.map((item) => ({
    id: stablePlaceId({ source: "tixcraft", name: item.title, sourceUrl: item.link }),
    name: item.title,
    type: "concert" as const,
    source: "tixcraft",
    category: "indoor" as const,
    ...locateVenue(item.venue),
    imageUrl: item.imageUrl,
    sourceUrl: item.link,
    ...parseDateRange(item.date, today),
    goodFor: "date" as const,
  }));
}
