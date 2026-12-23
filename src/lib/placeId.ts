import type { Place } from "@/types";

// 各來源網址中的活動編號。同步與前端（最愛）共用，不可 import server-only 模組。
const URL_KEYS: Record<string, { prefix: string; pattern: RegExp; hash?: boolean }> = {
  atmovies: { prefix: "atm", pattern: /\/movie\/(f[a-z0-9]+)/i },
  "era-ticket": { prefix: "era", pattern: /PRODUCT_ID=([A-Z0-9]+)/i },
  kham: { prefix: "kham", pattern: /PRODUCT_ID=([A-Z0-9]+)/i },
  mna: { prefix: "mna", pattern: /PRODUCT_ID=([A-Z0-9]+)/i },
  // 網址是很長的中文標題，取 hash
  huashan: { prefix: "huashan", pattern: /\/exhibition[_/]([^/?#]+)/, hash: true },
  songshan: { prefix: "songshan", pattern: /\/activity\/([^/?#]+)/ },
  ntsec: { prefix: "ntsec", pattern: /[?&]a=(\d+)/ },
  tixcraft: { prefix: "tixcraft", pattern: /\/detail\/([^/?#]+)/ },
  opentix: { prefix: "opentix", pattern: /\/event\/(\d+)/ },
  // 連結是主辦單位官網、沒有編號，一律用名稱
  twtc: { prefix: "twtc", pattern: /(?!)/ },
};

// cyrb53：53-bit 字串雜湊，瀏覽器與 Node 結果一致。只用來產生識別碼，非安全用途
function hash(text: string): string {
  let h1 = 0xdeadbeef;
  let h2 = 0x41c6ce57;
  for (let i = 0; i < text.length; i++) {
    const c = text.charCodeAt(i);
    h1 = Math.imul(h1 ^ c, 2654435761);
    h2 = Math.imul(h2 ^ c, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return (4294967296 * (2097151 & h2) + (h1 >>> 0)).toString(36);
}

/**
 * 跨次同步都不變的 id：由來源網址中的活動編號推導，沒有編號時用名稱。
 *
 * 舊版 id 是流水號（atm-0、atm-1…），每次同步都會重排，導致最愛指到別的活動。
 * 舊的最愛存有 sourceUrl，對它們呼叫這支即可換算成新 id。重複套用結果不變。
 * 不在表中的來源（文化部、桃園、台北景點、口袋名單）id 本來就穩定，原樣回傳。
 */
export function stablePlaceId(
  place: Pick<Place, "source" | "name" | "sourceUrl"> & { id?: string }
): string {
  const key = URL_KEYS[place.source];
  if (!key) return place.id ?? `${place.source}-${hash(place.name)}`;

  const slug = place.sourceUrl?.match(key.pattern)?.[1];
  if (!slug) return `${key.prefix}-n${hash(place.name.trim())}`;
  return `${key.prefix}-${key.hash ? hash(slug) : slug}`;
}
