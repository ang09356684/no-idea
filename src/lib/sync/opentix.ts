import { readRawJson } from "@/lib/data";
import { taipeiToday } from "@/lib/dates";
import { decodeEntities, htmlToText } from "@/lib/html";
import { typeFromCategory } from "@/lib/sync/classify";
import { stablePlaceId } from "@/lib/placeId";
import { fetchText } from "@/lib/sync/http";
import { mapPool } from "@/lib/sync/pool";
import { syncSource } from "@/lib/sync/source";
import { locateVenue, pickSessions } from "@/lib/sync/venues";
import type { Place, SyncResult } from "@/types";

const SITEMAP_URL = "https://www.opentix.life/otWebSitemap.xml";
const CONCURRENCY = 12;

interface OpentixSession {
  startDate: string;
  endDate: string;
  venue: string;
  city: string;
  street: string;
}

interface OpentixRaw {
  title: string;
  /** 網站分類："音樂"、"戲劇"、"電影"、"商品"… */
  category: string;
  sessions: OpentixSession[];
  link: string;
}

interface EventLd {
  "@type"?: string;
  name?: string;
  startDate?: string;
  endDate?: string;
  location?: {
    name?: string;
    address?: { addressLocality?: string; streetAddress?: string };
  };
}

export function parseOpentixSitemap(xml: string): string[] {
  return [...new Set(xml.match(/https:\/\/www\.opentix\.life\/event\/\d+/g) ?? [])];
}

// 詳情頁每個場次都有一段 schema.org Event 的 JSON-LD，含日期、場館與完整地址
export function parseOpentixDetail(html: string, link: string): OpentixRaw | null {
  const events: EventLd[] = [];
  for (const [, json] of html.matchAll(
    /<script[^>]*application\/ld\+json[^>]*>([\s\S]*?)<\/script>/g
  )) {
    try {
      const ld = JSON.parse(json) as EventLd;
      if (ld["@type"] === "Event") events.push(ld);
    } catch {
      // 個別 JSON-LD 壞掉就略過
    }
  }
  const title = decodeEntities(events[0]?.name ?? "").trim();
  if (!title) return null;

  return {
    title,
    category: htmlToText(html).match(/類別：\s*(\S+)/)?.[1] ?? "",
    sessions: events.flatMap((e) => {
      const startDate = e.startDate?.slice(0, 10);
      if (!startDate) return [];
      return {
        startDate,
        endDate: e.endDate?.slice(0, 10) ?? startDate,
        venue: e.location?.name?.trim() ?? "",
        city: e.location?.address?.addressLocality?.trim() ?? "",
        street: e.location?.address?.streetAddress?.trim() ?? "",
      };
    }),
    link,
  };
}

export function syncOpentix(): Promise<SyncResult> {
  return syncSource("opentix", "performances-opentix.json", async () => {
    const urls = parseOpentixSitemap(await fetchText(SITEMAP_URL));
    let failures = 0;
    const items = await mapPool(urls, CONCURRENCY, async (url) => {
      try {
        return parseOpentixDetail(await fetchText(url), url);
      } catch {
        failures++;
        return null;
      }
    });
    if (failures > urls.length / 2) {
      throw new Error(`詳情頁失敗 ${failures}/${urls.length}`);
    }
    return items.filter((item) => item !== null);
  });
}

function locate(s: OpentixSession) {
  if (!s.city) return locateVenue(s.venue);
  return { address: `${s.city}${s.street} ${s.venue}`.trim(), district: "其他" };
}

export function opentixPlaces(today: string = taipeiToday()): Place[] {
  const raw: OpentixRaw[] = readRawJson("performances-opentix.json");
  return raw.flatMap((item) => {
    const type = typeFromCategory(item.category, item.title);
    const picked = pickSessions(
      item.sessions.map((s) => ({
        startDate: s.startDate,
        endDate: s.endDate,
        location: locate(s),
      })),
      today
    );
    if (!type || !picked) return [];
    return {
      id: stablePlaceId({ source: "opentix", name: item.title, sourceUrl: item.link }),
      name: item.title,
      type,
      source: "opentix",
      category: "indoor" as const,
      ...picked,
      sourceUrl: item.link,
      goodFor: "both" as const,
    };
  });
}
