// 日期輔助函式。日期一律用 "YYYY-MM-DD" 字串，可直接比大小。
// client / server 共用，不可 import server-only 模組。

/** 台灣當下的日期。Vercel / GitHub Actions 都跑 UTC，不能直接用本地時區。 */
export function taipeiToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Taipei",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

/** 活動是否已結束。沒有 endDate（景點、電影…）視為未結束。 */
export function isEnded(place: { endDate?: string }, today: string): boolean {
  return Boolean(place.endDate) && place.endDate! < today;
}

export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to) - Date.parse(from)) / 86_400_000);
}
