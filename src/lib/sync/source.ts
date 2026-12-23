import { writeRawJson } from "@/lib/data";
import type { SyncResult } from "@/types";

/**
 * 各來源共用的同步外殼：抓取 → 檢查 → 寫 raw。
 * 抓到 0 筆視為失敗（多半是網站改版或被擋），不覆寫既有 raw，
 * 由 combine 沿用上次的資料（見 carry-over.ts）。
 */
export async function syncSource<T>(
  source: string,
  filename: string,
  fetchItems: () => Promise<T[]>
): Promise<SyncResult> {
  try {
    const items = await fetchItems();
    if (items.length === 0) {
      throw new Error("解析到 0 筆，可能是網站改版或回傳了非預期內容");
    }
    writeRawJson(filename, items);
    return { source, status: "success", count: items.length };
  } catch (e) {
    return {
      source,
      status: "error",
      count: 0,
      error: e instanceof Error ? e.message : String(e),
    };
  }
}
