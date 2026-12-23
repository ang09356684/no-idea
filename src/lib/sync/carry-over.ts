import { daysBetween, isEnded } from "@/lib/dates";
import { normalizeForDedup } from "@/lib/dedup";
import type { Place } from "@/types";

/** 來源持續失敗時，舊資料最多沿用幾天 */
export const MAX_STALE_DAYS = 28;

// 筆數驟減的判定：原本至少這麼多筆，而新的不到這個比例
const DROP_MIN_PREVIOUS = 20;
const DROP_RATIO = 0.3;

interface Input {
  fresh: Place[];
  /** 該來源上次出貨的資料 */
  previous: Place[];
  failed: boolean;
  today: string;
}

/**
 * 決定單一來源這次要出貨的資料。
 * - 失敗：沿用上次的
 * - 成功但筆數驟減：新的為主，補上舊的（來源偶爾只回一小部分資料）
 * - 其他：直接用新的
 * 沿用的項目標上 staleSince；已結束或沿用超過 MAX_STALE_DAYS 的不留。
 */
export function resolveSource({ fresh, previous, failed, today }: Input): {
  places: Place[];
  carried: number;
} {
  const reusable = previous
    .map((p) => ({ ...p, staleSince: p.staleSince ?? today }))
    .filter(
      (p) =>
        !isEnded(p, today) && daysBetween(p.staleSince, today) <= MAX_STALE_DAYS
    );

  if (failed) return { places: reusable, carried: reusable.length };

  const dropped =
    reusable.length >= DROP_MIN_PREVIOUS &&
    fresh.length < reusable.length * DROP_RATIO;
  if (!dropped) return { places: fresh, carried: 0 };

  const names = new Set(fresh.map((p) => normalizeForDedup(p.name)));
  const missing = reusable.filter((p) => !names.has(normalizeForDedup(p.name)));
  return { places: [...fresh, ...missing], carried: missing.length };
}
