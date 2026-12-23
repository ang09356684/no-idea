import type { PlaceType } from "@/types";

// 類型的顯示名稱、順序與顏色。client / server 共用，只放純資料。
export const TYPE_LABELS: Record<PlaceType, string> = {
  exhibition: "展覽",
  concert: "演唱會",
  music: "音樂會",
  theater: "戲劇",
  movie: "電影",
  attraction: "景點",
  food: "美食",
};

export const PLACE_TYPES = Object.keys(TYPE_LABELS) as PlaceType[];

/** 美食以外都算「活動」 */
export function isActivityType(type: PlaceType): boolean {
  return type !== "food";
}

export const TYPE_COLORS: Record<PlaceType, string> = {
  exhibition: "bg-purple-100 text-purple-700",
  concert: "bg-rose-100 text-rose-700",
  music: "bg-indigo-100 text-indigo-700",
  theater: "bg-fuchsia-100 text-fuchsia-700",
  movie: "bg-blue-100 text-blue-700",
  attraction: "bg-green-100 text-green-700",
  food: "bg-orange-100 text-orange-700",
};
