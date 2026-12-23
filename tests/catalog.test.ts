import assert from "node:assert/strict";
import { test } from "node:test";
import { readCombinedPlaces } from "@/lib/data";
import { stablePlaceId } from "@/lib/placeId";
import { isServed } from "@/lib/sync/venues";

// 檢查「實際要出貨」的 data/combined/all-places.json
const places = readCombinedPlaces();

test("catalog：必要欄位齊全、id 唯一且穩定", () => {
  assert.ok(places.length > 100, `只有 ${places.length} 筆`);
  assert.equal(new Set(places.map((p) => p.id)).size, places.length);
  for (const p of places) {
    assert.ok(p.name && p.type && p.source && typeof p.address === "string", JSON.stringify(p));
    assert.equal(p.id, stablePlaceId(p));
  }
});

test("catalog：日期格式一致、不含服務範圍外的活動", () => {
  for (const p of places) {
    for (const d of [p.startDate, p.endDate]) {
      if (d) assert.match(d, /^\d{4}-\d{2}-\d{2}$/, p.name);
    }
    assert.ok(isServed(p.address), `${p.name} ${p.address}`);
  }
});
