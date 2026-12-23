import { readFileSync, writeFileSync, existsSync, mkdirSync } from "fs";
import path from "path";
import { isEnded, taipeiToday } from "@/lib/dates";
import type { Place } from "@/types";

const DATA_DIR = path.join(process.cwd(), "data");
const RAW_DIR = path.join(DATA_DIR, "raw");
const COMBINED_DIR = path.join(DATA_DIR, "combined");
const CATALOG_PATH = path.join(COMBINED_DIR, "all-places.json");

function ensureDir(dir: string) {
  if (!existsSync(dir)) {
    mkdirSync(dir, { recursive: true });
  }
}

export function readRawJson<T>(filename: string): T {
  const filePath = path.join(RAW_DIR, filename);
  if (!existsSync(filePath)) return [] as unknown as T;
  return JSON.parse(readFileSync(filePath, "utf-8"));
}

export function writeRawJson(filename: string, data: unknown): void {
  ensureDir(RAW_DIR);
  writeFileSync(
    path.join(RAW_DIR, filename),
    JSON.stringify(data, null, 2),
    "utf-8"
  );
}

export function readCombinedPlaces(): Place[] {
  if (!existsSync(CATALOG_PATH)) return [];
  return JSON.parse(readFileSync(CATALOG_PATH, "utf-8"));
}

/** 線上服務用：讀取時才濾掉已結束的活動，同步停擺時也不會推薦過期內容 */
export function readActivePlaces(today: string = taipeiToday()): Place[] {
  return readCombinedPlaces().filter((p) => !isEnded(p, today));
}

export function writeCombinedPlaces(places: Place[]): void {
  ensureDir(COMBINED_DIR);
  writeFileSync(CATALOG_PATH, JSON.stringify(places, null, 2), "utf-8");
}
