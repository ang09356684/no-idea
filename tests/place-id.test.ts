import assert from "node:assert/strict";
import { test } from "node:test";
import { stablePlaceId } from "@/lib/placeId";

test("id 由來源網址推導，與順序無關", () => {
  const id = (source: string, sourceUrl: string) => stablePlaceId({ source, name: "n", sourceUrl });
  assert.equal(id("atmovies", "https://www.atmovies.com.tw/movie/fden31378509/"), "atm-fden31378509");
  assert.equal(id("kham", "https://www.kham.com.tw/x?PRODUCT_ID=P1JDS1Y3"), "kham-P1JDS1Y3");
  assert.equal(id("ntsec", "https://www.ntsec.gov.tw/article/detail.aspx?a=6210"), "ntsec-6210");
  assert.equal(id("opentix", "https://www.opentix.life/event/168"), "opentix-168");
  assert.equal(id("tixcraft", "https://tixcraft.com/activity/detail/27_x"), "tixcraft-27_x");
  assert.match(id("huashan", "https://www.huashan1914.com/exhibition/%E8%B2%93"), /^huashan-[a-z0-9]+$/);
});

test("舊的流水號最愛可換算，且重複套用不變", () => {
  const legacy = {
    id: "atm-12",
    source: "atmovies",
    name: "沙丘",
    sourceUrl: "https://www.atmovies.com.tw/movie/fden31378509/",
  };
  const id = stablePlaceId(legacy);
  assert.equal(id, "atm-fden31378509");
  assert.equal(stablePlaceId({ ...legacy, id }), id);
});

test("沒有編號的來源用名稱；本來就穩定的來源不變", () => {
  const twtc = (name: string) => stablePlaceId({ source: "twtc", name, sourceUrl: "http://a.com" });
  assert.equal(twtc("旅展"), twtc("旅展"));
  assert.notEqual(twtc("旅展"), twtc("書展"));
  assert.equal(stablePlaceId({ id: "pocket-1", source: "pocket", name: "x" }), "pocket-1");
  assert.equal(stablePlaceId({ id: "culture-abc", source: "culture", name: "x" }), "culture-abc");
});
