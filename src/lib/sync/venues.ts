import { addressCity } from "@/lib/districts";

/** 查不到場館時的地址。刻意不含縣市字樣，讓嚴格地點篩選視為「地點不明」（plan 14） */
export const UNKNOWN_ADDRESS = "場地請見售票頁";

// 服務範圍：首頁可選的縣市 + 新北（雙北生活圈）。確定在其他縣市的活動不收。
const SERVED_CITIES = new Set(["台北", "新北", "桃園", "宜蘭", "台中"]);

/** 地址在服務範圍內，或判不出縣市 */
export function isServed(address: string): boolean {
  const city = addressCity(address);
  return city === null || SERVED_CITIES.has(city);
}

interface Venue {
  pattern: RegExp;
  city: string;
  district: string;
  name: string;
}

// 常見場館 → 縣市與行政區。由上往下比對，名稱較明確的要放前面
// （例："高雄流行音樂中心" 必須先於 "流行音樂中心"）。
const VENUES: Venue[] = [
  { pattern: /海音館|高雄流行音樂中心/, city: "高雄市", district: "鹽埕區", name: "高雄流行音樂中心" },
  { pattern: /衛武營/, city: "高雄市", district: "鳳山區", name: "衛武營國家藝術文化中心" },
  { pattern: /高雄巨蛋/, city: "高雄市", district: "左營區", name: "高雄巨蛋" },
  { pattern: /國家體育場|世運主場館/, city: "高雄市", district: "左營區", name: "國家體育場" },
  { pattern: /岡山文化中心/, city: "高雄市", district: "岡山區", name: "岡山文化中心" },
  { pattern: /[臺台]中國家歌劇院|[臺台]中歌劇院/, city: "臺中市", district: "西屯區", name: "臺中國家歌劇院" },
  { pattern: /[臺台]中.{0,8}中山堂/, city: "臺中市", district: "北區", name: "臺中市中山堂" },
  { pattern: /Zepp New Taipei/i, city: "新北市", district: "新莊區", name: "Zepp New Taipei" },
  { pattern: /新莊體育館/, city: "新北市", district: "新莊區", name: "新莊體育館" },
  { pattern: /桃園巨蛋|桃園市立綜合體育館/, city: "桃園市", district: "桃園區", name: "桃園市立綜合體育館（桃園巨蛋）" },
  { pattern: /國立體育大學|林口體育館/, city: "桃園市", district: "龜山區", name: "國立體育大學綜合體育館" },
  { pattern: /MESSE TAOYUAN|桃園會展中心/i, city: "桃園市", district: "大園區", name: "桃園會展中心" },
  { pattern: /國家音樂廳/, city: "臺北市", district: "中正區", name: "國家音樂廳" },
  { pattern: /國家戲劇院/, city: "臺北市", district: "中正區", name: "國家戲劇院" },
  { pattern: /兩廳院/, city: "臺北市", district: "中正區", name: "國家兩廳院" },
  { pattern: /[臺台]北.{0,4}中山堂/, city: "臺北市", district: "中正區", name: "臺北市中山堂" },
  { pattern: /大巨蛋|Taipei Dome/i, city: "臺北市", district: "信義區", name: "臺北大巨蛋" },
  { pattern: /小巨蛋/, city: "臺北市", district: "松山區", name: "臺北小巨蛋" },
  { pattern: /流行音樂中心/, city: "臺北市", district: "南港區", name: "臺北流行音樂中心" },
  { pattern: /南港展覽館|Nangang Exhibition/i, city: "臺北市", district: "南港區", name: "南港展覽館" },
  { pattern: /國際會議中心|TICC/, city: "臺北市", district: "信義區", name: "台北國際會議中心 TICC" },
  { pattern: /世貿/, city: "臺北市", district: "信義區", name: "台北世貿中心" },
  { pattern: /SUB LIVE/i, city: "臺北市", district: "南港區", name: "SUB LIVE" },
  { pattern: /WESTAR/i, city: "臺北市", district: "萬華區", name: "WESTAR" },
  { pattern: /Clapper Studio/i, city: "臺北市", district: "中正區", name: "Clapper Studio" },
  { pattern: /Legacy TERA/i, city: "臺北市", district: "南港區", name: "Legacy TERA" },
  { pattern: /Legacy Taipei/i, city: "臺北市", district: "中正區", name: "Legacy Taipei" },
  { pattern: /[臺台]灣戲曲中心/, city: "臺北市", district: "士林區", name: "臺灣戲曲中心" },
  { pattern: /[臺台]北表演藝術中心/, city: "臺北市", district: "士林區", name: "臺北表演藝術中心" },
];

export interface Location {
  address: string;
  district: string;
}

const UNKNOWN: Location = { address: UNKNOWN_ADDRESS, district: "不限" };

function toLocation(v: Venue): Location {
  return { address: `${v.city}${v.district} ${v.name}`, district: v.district };
}

/** 單一場館名稱 → 地點。認不得但名稱含縣市時直接採用；都不行就保留原文、不猜縣市 */
export function locateVenue(venue: string): Location {
  const text = venue.trim();
  if (!text) return UNKNOWN;
  const known = VENUES.find((v) => v.pattern.test(text));
  if (known) return toLocation(known);
  return { address: text, district: addressCity(text) ? "其他" : "不限" };
}

// 標題常見寫法："…IN TAIPEI"、"…-台北站"、"高雄場"
const TITLE_CITIES: [RegExp, string][] = [
  [/\bNEW TAIPEI\b|新北[場站]/i, "新北市"],
  [/\bTAIPEI\b|[臺台]北[場站]/i, "臺北市"],
  [/\bKAOHSIUNG\b|高雄[場站]/i, "高雄市"],
  [/\bTAICHUNG\b|[臺台]中[場站]/i, "臺中市"],
  [/\bTAOYUAN\b|桃園[場站]/i, "桃園市"],
  [/\bTAINAN\b|[臺台]南[場站]/i, "臺南市"],
];

/**
 * 沒有結構化場館欄位時，依序從標題、詳情頁內文找已知場館或縣市。
 * 內文提到多個場館（巡演）時，優先取服務範圍內的。
 */
export function locateFromText(title: string, body: string): Location {
  const inTitle = VENUES.find((v) => v.pattern.test(title));
  if (inTitle) return toLocation(inTitle);

  const titleCity = TITLE_CITIES.find(([re]) => re.test(title))?.[1];
  const inBody = VENUES.filter((v) => v.pattern.test(body))
    .map(toLocation)
    .filter((l) => !titleCity || l.address.startsWith(titleCity));
  const best = inBody.find((l) => isServed(l.address)) ?? inBody[0];
  if (best) return best;

  return titleCity ? { address: titleCity, district: "其他" } : UNKNOWN;
}

export interface Session {
  startDate: string;
  endDate: string;
  location: Location;
}

/**
 * 從多場次中挑一個城市：優先服務範圍內最近的一場，其餘同城市場次併成起訖日。
 * 全部場次都已結束時回傳 null。
 */
export function pickSessions(
  sessions: Session[],
  today: string
): (Location & { startDate: string; endDate: string }) | null {
  const upcoming = sessions
    .filter((s) => s.endDate >= today)
    .sort((a, b) => a.startDate.localeCompare(b.startDate));
  const first =
    upcoming.find((s) => addressCity(s.location.address) && isServed(s.location.address)) ??
    upcoming.find((s) => isServed(s.location.address)) ??
    upcoming[0];
  if (!first) return null;

  const city = addressCity(first.location.address);
  const same = upcoming.filter((s) => addressCity(s.location.address) === city);
  return {
    ...first.location,
    startDate: first.startDate,
    endDate: same.reduce((max, s) => (s.endDate > max ? s.endDate : max), first.endDate),
  };
}
