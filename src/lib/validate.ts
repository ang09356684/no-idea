import { PLACE_TYPES } from "@/lib/placeTypes";
import type { GenerateRequest, Place } from "@/types";

// 外部輸入（API 請求、匯入檔）的驗證。純函式，client / server 共用。

/** 筆數上限：遠大於正常使用量，只用來擋掉不合理的請求 */
export const MAX_POCKET_PLACES = 1000;
export const MAX_IDS = 5000;

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function text(value: unknown, maxLength: number): string {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function oneOf<T extends string>(value: unknown, allowed: readonly T[]): T | undefined {
  return allowed.find((a) => a === value);
}

function finite(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

function isoDate(value: unknown): string | undefined {
  return typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : undefined;
}

/** 只收 http(s)，擋掉 javascript: 之類會被當成連結點開的網址 */
function httpUrl(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 2000) return undefined;
  try {
    return /^https?:$/.test(new URL(value).protocol) ? value : undefined;
  } catch {
    return undefined;
  }
}

// id 會直接當 Firestore 文件 id 使用，不可含 "/"
function safeId(value: unknown): string | undefined {
  return typeof value === "string" && /^[A-Za-z0-9][\w-]{0,127}$/.test(value) ? value : undefined;
}

/** 清洗一筆口袋項目：只留已知欄位；缺名稱或類型不明回傳 null */
function parsePocketPlace(value: unknown): (Omit<Place, "id"> & { id?: string }) | null {
  if (!isObject(value)) return null;
  const name = text(value.name, 200);
  const type = oneOf(value.type, PLACE_TYPES);
  if (!name || !type) return null;

  const optional = {
    lat: finite(value.lat),
    lng: finite(value.lng),
    imageUrl: httpUrl(value.imageUrl),
    sourceUrl: httpUrl(value.sourceUrl),
    startDate: isoDate(value.startDate),
    endDate: isoDate(value.endDate),
    price: text(value.price, 100) || undefined,
  };
  return {
    id: safeId(value.id),
    name,
    type,
    source: "pocket",
    category: oneOf(value.category, ["indoor", "outdoor", "both"]) ?? "both",
    address: text(value.address, 300),
    district: text(value.district, 20) || "不限",
    goodFor: oneOf(value.goodFor, ["date", "solo", "both"]) ?? "both",
    ...Object.fromEntries(Object.entries(optional).filter(([, v]) => v !== undefined)),
  };
}

/**
 * 逐筆清洗口袋名單，壞的略過、其餘照用。
 * id 缺漏、不合法或重複時以 newId 補上。
 */
export function parsePocketList(
  values: unknown[],
  newId: (index: number) => string
): { places: Place[]; skipped: number } {
  const places: Place[] = [];
  const ids = new Set<string>();
  values.slice(0, MAX_POCKET_PLACES).forEach((value, index) => {
    const parsed = parsePocketPlace(value);
    if (!parsed) return;
    const id = parsed.id && !ids.has(parsed.id) ? parsed.id : newId(index);
    ids.add(id);
    places.push({ ...parsed, id });
  });
  return { places, skipped: values.length - places.length };
}

function parseIds(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter((v): v is string => typeof v === "string").slice(0, MAX_IDS);
}

/** 驗證 /api/generate 的內容；格式不對回傳 null */
export function parseGenerateRequest(body: unknown): GenerateRequest | null {
  if (!isObject(body)) return null;

  // 舊版網址的 type 是逗號分隔字串
  const rawTypes = typeof body.type === "string" ? body.type.split(",") : body.type;
  if (!Array.isArray(rawTypes)) return null;
  const type = rawTypes.flatMap((t) => oneOf(t, ["all", ...PLACE_TYPES] as const) ?? []);
  if (type.length === 0) return null;

  const setting = oneOf(body.setting ?? "both", ["indoor", "outdoor", "both"]);
  const district = body.district ?? "不限";
  const exclude = parseIds(body.exclude ?? []);
  const pocketList = body.pocketList ?? [];
  if (!setting || typeof district !== "string" || !exclude || !Array.isArray(pocketList)) {
    return null;
  }

  return {
    type,
    setting,
    district,
    exclude,
    pocketList: parsePocketList(pocketList, (i) => `pocket-x${i}`).places,
  };
}

/** 驗證 /api/check-favorites 的內容；格式不對回傳 null */
export function parseCheckFavoritesRequest(body: unknown): string[] | null {
  return isObject(body) ? parseIds(body.ids) : null;
}
