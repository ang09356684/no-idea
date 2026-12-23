import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { normalizeDistrict } from "@/lib/districts";
import { isEnded, taipeiToday } from "@/lib/dates";
import { resolveSource } from "@/lib/sync/carry-over";
import { fetchText, HttpError } from "@/lib/sync/http";
import type { Place } from "@/types";

const TODAY = "2026-12-23";
const place = (name: string, extra: Partial<Place> = {}): Place => ({
  id: name,
  name,
  type: "exhibition",
  source: "s",
  category: "indoor",
  address: "臺北市大安區",
  district: "臺北市大安區",
  goodFor: "both",
  ...extra,
});
const many = (n: number, prefix: string) =>
  Array.from({ length: n }, (_, i) => place(`${prefix}${i}`));

afterEach(() => mock.restoreAll());

test("失敗的來源沿用舊資料，並標上起始日", () => {
  const r = resolveSource({ fresh: [], previous: [place("a")], failed: true, today: TODAY });
  assert.deepEqual(r.places.map((p) => [p.name, p.staleSince]), [["a", TODAY]]);
  assert.equal(r.carried, 1);
});

test("沿用時丟掉已結束與超過 28 天的項目", () => {
  const previous = [
    place("ended", { endDate: "2026-12-22" }),
    place("last-day", { endDate: TODAY }),
    place("too-old", { staleSince: "2026-11-24" }),
    place("ok", { staleSince: "2026-11-25" }),
  ];
  const r = resolveSource({ fresh: [], previous, failed: true, today: TODAY });
  assert.deepEqual(r.places.map((p) => p.name), ["last-day", "ok"]);
});

test("筆數驟減時新舊合併，不重複", () => {
  const previous = many(20, "p");
  const r = resolveSource({ fresh: [place("p0"), place("new")], previous, failed: false, today: TODAY });
  assert.equal(r.places.length, 21);
  assert.equal(r.places.filter((p) => p.name === "p0").length, 1);
  assert.equal(r.carried, 19);
});

test("正常變動直接用新資料", () => {
  const r = resolveSource({ fresh: many(10, "n"), previous: many(20, "p"), failed: false, today: TODAY });
  assert.equal(r.places.length, 10);
  assert.equal(r.carried, 0);
});

test("沿用資料的 district 可重複正規化", () => {
  assert.equal(normalizeDistrict("臺北市大安區新生南路", "臺北市大安區"), "臺北市大安區");
});

test("fetchText：4xx 直接失敗不重試，5xx 會重試", async () => {
  const f = mock.method(globalThis, "fetch", async () => new Response("no", { status: 403 }));
  await assert.rejects(fetchText("https://x.test", [0, 0]), HttpError);
  assert.equal(f.mock.callCount(), 1);

  let n = 0;
  mock.method(globalThis, "fetch", async () =>
    ++n < 3 ? new Response("", { status: 503 }) : new Response("ok")
  );
  assert.equal(await fetchText("https://x.test", [0, 0]), "ok");
});

test("taipeiToday 以台灣時區換日；當天結束的活動仍有效", () => {
  assert.equal(taipeiToday(new Date("2026-12-22T16:00:00Z")), "2026-12-23");
  assert.equal(taipeiToday(new Date("2026-12-22T15:59:00Z")), "2026-12-22");
  assert.equal(isEnded({ endDate: TODAY }, TODAY), false);
  assert.equal(isEnded({}, TODAY), false);
});
