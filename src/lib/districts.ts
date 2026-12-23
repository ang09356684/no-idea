// 共用的縣市 / 行政區資料與輔助函式。
// 同時被 client (InputForm) 與 server (generate / combine) 使用，故只放純資料與純函式，
// 不可 import fs 等 server-only 模組。
//
// 行政區清單來源：vinta 的台灣縣市行政區清單
// https://gist.github.com/vinta/079cb8d4da486f471365c31388ed1b85
//
// ⚠️ 跨縣市同名行政區（如「大安區」台北、台中都有）採「縣市+區」複合鍵（對策 A），
// 例：臺北市大安區 / 臺中市大安區，比對與 UI value 都用複合鍵。

// 城市顯示順序（首頁地點篩選用，"不限" 由 InputForm 自行前綴）
export const CITIES = ["台北", "桃園", "宜蘭", "台中"] as const;

// 城市 → address 字串比對用的關鍵字（city-wide 篩選）
export const CITY_KEYWORDS: Record<string, string[]> = {
  台北: ["臺北", "台北"],
  桃園: ["桃園"],
  宜蘭: ["宜蘭"],
  台中: ["臺中", "台中"],
};

// 城市 → 複合鍵前綴用的正規縣市全名
export const CITY_FULL: Record<string, string> = {
  台北: "臺北市",
  桃園: "桃園市",
  宜蘭: "宜蘭縣",
  台中: "臺中市",
};

export const CITY_DISTRICTS: Record<string, string[]> = {
  台北: [
    "中正區", "大安區", "信義區", "中山區", "松山區", "大同區",
    "萬華區", "士林區", "北投區", "文山區", "南港區", "內湖區",
  ],
  桃園: [
    "桃園區", "中壢區", "平鎮區", "八德區", "楊梅區", "蘆竹區",
    "龜山區", "大園區", "觀音區", "新屋區", "大溪區", "龍潭區", "復興區",
  ],
  宜蘭: [
    "宜蘭市", "羅東鎮", "蘇澳鎮", "頭城鎮", "礁溪鄉", "壯圍鄉",
    "員山鄉", "冬山鄉", "五結鄉", "三星鄉", "大同鄉", "南澳鄉",
  ],
  台中: [
    "中區", "東區", "南區", "西區", "北區", "北屯區", "西屯區", "南屯區",
    "太平區", "大里區", "霧峰區", "烏日區", "豐原區", "后里區", "東勢區",
    "石岡區", "新社區", "和平區", "神岡區", "潭子區", "大雅區", "大肚區",
    "龍井區", "沙鹿區", "梧棲區", "清水區", "大甲區", "外埔區", "大安區",
  ],
};

// 複合鍵：("台北", "大安區") → "臺北市大安區"
export function districtKey(city: string, district: string): string {
  return (CITY_FULL[city] ?? "") + district;
}

// 地址所在的「有行政區清單的」縣市 key（台北/桃園/…）；其他縣市或判不出回 null
export function cityOf(address: string): string | null {
  const city = addressCity(address);
  return city && city in CITY_DISTRICTS ? city : null;
}

/**
 * 從地址找行政區（不含縣市前綴），找不到回 null。
 * 限定在地址所屬縣市的清單內找，才不會把台中的大安區當成台北的。
 */
export function detectDistrict(address: string): string | null {
  const city = cityOf(address);
  if (!city) {
    if (addressCity(address)) {
      // 沒有清單的縣市（如新北）：取縣市後面的行政區字樣
      return address.match(/[市縣](.{1,3}?[區鄉鎮市])/)?.[1] ?? null;
    }
    return firstDistrict(address, Object.values(CITY_DISTRICTS).flat());
  }
  // 先去掉縣市全名，避免「臺中市中區」以外的字樣誤中
  const rest = address.replace(/[臺台]北市|桃園市|宜蘭縣|[臺台]中市/, "");
  return firstDistrict(rest, CITY_DISTRICTS[city]);
}

function firstDistrict(text: string, districts: string[]): string | null {
  let best: string | null = null;
  let bestAt = Infinity;
  for (const d of districts) {
    const at = text.indexOf(d);
    if (at >= 0 && at < bestAt) {
      best = d;
      bestAt = at;
    }
  }
  return best;
}

// 把各來源的 (address, 原始 district) 正規化成複合鍵。
// - 已是複合鍵 → 原樣（可重複套用）
// - 原始 district 是該縣市真實的行政區 → "縣市全名 + 行政區"
// - 否則從 address 找（含舊版存成「不限」的口袋名單）
// - 都判不出 → 保留 "不限"，其餘為 "其他"
export function normalizeDistrict(address: string, district: string): string {
  if (placeDistrictKey(district)) return district;
  const city = cityOf(address);
  if (!city) return district || "其他";

  if (CITY_DISTRICTS[city].includes(district)) return CITY_FULL[city] + district;
  const detected = detectDistrict(address);
  if (detected) return CITY_FULL[city] + detected;
  return district === "不限" ? "不限" : "其他";
}

// 複合鍵去掉縣市前綴供顯示："臺北市大安區" → "大安區"
export function districtDisplay(district: string): string {
  for (const full of Object.values(CITY_FULL)) {
    if (district.startsWith(full) && district.length > full.length) {
      return district.slice(full.length);
    }
  }
  return district;
}

// 行政區短標籤（chip 顯示用）："大安區" → "大安"、"羅東鎮" → "羅東"。
// 去字尾後若不足 2 字（如台中「中區/東區」會變單字「中/東」難辨識）則保留原名。
export function districtShortLabel(district: string): string {
  const short = district.replace(/[區鄉鎮市]$/, "");
  return short.length >= 2 ? short : district;
}

// 全台縣市關鍵字（含未支援的縣市），供 addressCity 判定「地址確定在哪個縣市」。
// 用於嚴格地點篩選（plan 14）：排除確定在其他縣市的資料，不跨縣市補。
export const ALL_CITY_KEYWORDS: Record<string, string[]> = {
  台北: ["臺北", "台北"],
  新北: ["新北"],
  桃園: ["桃園"],
  台中: ["臺中", "台中"],
  台南: ["臺南", "台南"],
  高雄: ["高雄"],
  基隆: ["基隆"],
  新竹: ["新竹"],
  宜蘭: ["宜蘭"],
  苗栗: ["苗栗"],
  彰化: ["彰化"],
  南投: ["南投"],
  雲林: ["雲林"],
  嘉義: ["嘉義"],
  屏東: ["屏東"],
  花蓮: ["花蓮"],
  台東: ["臺東", "台東"],
  澎湖: ["澎湖"],
  金門: ["金門"],
  連江: ["連江"],
};

// 地址所在的縣市（全台），回傳正規化 key（台北/高雄/…）；判不出回 null。
// 取最先出現的縣市字樣：「桃園市中壢區台北路」是桃園，不是台北。
export function addressCity(address: string): string | null {
  let best: string | null = null;
  let bestAt = Infinity;
  for (const [city, keywords] of Object.entries(ALL_CITY_KEYWORDS)) {
    for (const kw of keywords) {
      const at = address.indexOf(kw);
      if (at >= 0 && at < bestAt) {
        best = city;
        bestAt = at;
      }
    }
  }
  return best;
}

// place.district 若為「縣市+區」複合鍵則回傳該鍵，否則 null（"不限"/"其他" → null）。
export function placeDistrictKey(district: string): string | null {
  for (const full of Object.values(CITY_FULL)) {
    if (district.startsWith(full) && district.length > full.length) return district;
  }
  return null;
}
