import type { PlaceType } from "@/types";

const CONCERT_KEYWORDS = /演唱會|巡迴|Live|Tour|音樂節|Festival/i;

export function concertOrMusic(title: string): "concert" | "music" {
  return CONCERT_KEYWORDS.test(title) ? "concert" : "music";
}

/** 售票網站自己的分類 → PlaceType。商品、旅遊、講座等不屬於活動類型的回傳 null（不收） */
export function typeFromCategory(category: string, title: string): PlaceType | null {
  if (/演唱會/.test(category)) return "concert";
  if (/音樂/.test(category)) return concertOrMusic(title);
  if (/親子/.test(category) && /電影/.test(title)) return "movie";
  if (/戲劇|戲曲|舞蹈|親子/.test(category)) return "theater";
  if (/電影/.test(category)) return "movie";
  if (/展覽/.test(category)) return "exhibition";
  return null;
}
