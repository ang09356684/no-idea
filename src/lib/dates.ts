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

function ymd(y: string | number, m: string, d: string): string {
  return `${y}-${m.padStart(2, "0")}-${d.padStart(2, "0")}`;
}

/**
 * 從各網站的日期文字取出起訖日。
 * - 有年份："2027/05/01 (Sat.) ~ 2027/05/02 (Sun.)"、"2026.12.24 - 2026.12.27"、"2026年11月7日至2027年…"
 * - 無年份："10/01 ~ 10/03"、"01/04(一)" → 取離 today 最近的年份
 * 只有一個日期時起訖相同；抓不到日期回傳空物件。
 */
export function parseDateRange(
  text: string,
  today: string
): { startDate?: string; endDate?: string } {
  const full = [
    ...text.matchAll(/(\d{4})\s*[./年-]\s*(\d{1,2})\s*[./月-]\s*(\d{1,2})/g),
  ].map((m) => ymd(m[1], m[2], m[3]));
  if (full.length > 0) return { startDate: full[0], endDate: full.at(-1) };

  const partial = [...text.matchAll(/(\d{1,2})\/(\d{1,2})/g)];
  if (partial.length === 0) return {};

  const [, m1, d1] = partial[0];
  const [, m2, d2] = partial.at(-1)!;
  const thisYear = Number(today.slice(0, 4));
  const distance = (y: number) => Math.abs(daysBetween(today, ymd(y, m1, d1)));
  const year = [thisYear - 1, thisYear, thisYear + 1].reduce((best, y) =>
    distance(y) < distance(best) ? y : best
  );
  const startDate = ymd(year, m1, d1);
  const sameYearEnd = ymd(year, m2, d2);
  const endDate = sameYearEnd < startDate ? ymd(year + 1, m2, d2) : sameYearEnd;
  return { startDate, endDate };
}
