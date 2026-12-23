const TIMEOUT_MS = 15_000;
const RETRY_DELAYS_MS = [1_000, 3_000];

export class HttpError extends Error {
  constructor(
    public status: number,
    url: string
  ) {
    super(`HTTP ${status} ${url}`);
    this.name = "HttpError";
  }
}

// 4xx（被擋、頁面不存在）重試也不會好；逾時、斷線、5xx、429 才重試
function isRetryable(e: unknown): boolean {
  return !(e instanceof HttpError) || e.status >= 500 || e.status === 429;
}

/** 抓文字內容。非 2xx 一律拋錯 —— 被擋的錯誤頁不能當成「成功但 0 筆」。 */
export async function fetchText(
  url: string,
  retryDelays: number[] = RETRY_DELAYS_MS
): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      const res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
      if (!res.ok) throw new HttpError(res.status, url);
      return await res.text();
    } catch (e) {
      if (!isRetryable(e) || attempt >= retryDelays.length) throw e;
      await new Promise((r) => setTimeout(r, retryDelays[attempt]));
    }
  }
}

export async function fetchJson<T>(url: string): Promise<T> {
  return JSON.parse(await fetchText(url)) as T;
}
