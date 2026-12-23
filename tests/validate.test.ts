import assert from "node:assert/strict";
import { test } from "node:test";
import { POST as checkFavorites } from "@/app/api/check-favorites/route";
import { POST as generate } from "@/app/api/generate/route";
import { MAX_POCKET_PLACES, parseGenerateRequest, parsePocketList } from "@/lib/validate";

const newId = (i: number) => `new-${i}`;
const post = (body: string) => new Request("http://localhost/api", { method: "POST", body });

test("口袋名單：壞項目略過，缺漏欄位補預設值，未知欄位移除", () => {
  const { places, skipped } = parsePocketList(
    [
      { id: "pocket-1", name: " 小吃 ", type: "food", evil: 1, source: "opentix" },
      { name: "沒有類型" },
      { type: "food" },
      { name: "類型不明", type: "bar" },
      null,
      "text",
    ],
    newId
  );
  assert.equal(skipped, 5);
  assert.deepEqual(places, [
    {
      id: "pocket-1",
      name: "小吃",
      type: "food",
      source: "pocket",
      category: "both",
      address: "",
      district: "不限",
      goodFor: "both",
    },
  ]);
});

test("口袋名單：危險網址移除，不合法或重複的 id 重新產生", () => {
  const item = { name: "a", type: "food" };
  const { places } = parsePocketList(
    [
      { ...item, id: "x", sourceUrl: "javascript:alert(1)" },
      { ...item, id: "x", sourceUrl: "https://example.com/a" },
      { ...item, id: "a/b" },
      { ...item, id: "__proto__" },
    ],
    newId
  );
  assert.deepEqual(places.map((p) => p.id), ["x", "new-1", "new-2", "new-3"]);
  assert.deepEqual(places.map((p) => p.sourceUrl), [undefined, "https://example.com/a", undefined, undefined]);
});

test("口袋名單：超過上限的部分算略過", () => {
  const many = Array.from({ length: MAX_POCKET_PLACES + 5 }, () => ({ name: "a", type: "food" }));
  const { places, skipped } = parsePocketList(many, newId);
  assert.equal(places.length, MAX_POCKET_PLACES);
  assert.equal(skipped, 5);
});

test("parseGenerateRequest：相容逗號字串並補預設值；格式不對回 null", () => {
  assert.deepEqual(parseGenerateRequest({ type: "food,movie,bad" }), {
    type: ["food", "movie"],
    setting: "both",
    district: "不限",
    exclude: [],
    pocketList: [],
  });
  const bad = [null, [], {}, { type: [] }, { type: 1 }, { type: ["all"], setting: "x" },
    { type: ["all"], district: 1 }, { type: ["all"], exclude: "a" }, { type: ["all"], pocketList: {} }];
  for (const body of bad) assert.equal(parseGenerateRequest(body), null, JSON.stringify(body));
});

test("API：畸形請求回 400，缺地址的口袋項目不再造成 500", async () => {
  for (const body of ["not json", "{}", '{"type":[]}']) {
    assert.equal((await generate(post(body))).status, 400, body);
  }
  for (const body of ["not json", "{}", '{"ids":"a"}']) {
    assert.equal((await checkFavorites(post(body))).status, 400, body);
  }

  const res = await generate(
    post(JSON.stringify({ type: ["food"], district: "臺北市大安區", pocketList: [{ name: "無地址小吃", type: "food" }] }))
  );
  assert.equal(res.status, 200);
  assert.equal((await res.json()).itineraries[0].places[0].name, "無地址小吃");

  const checked = await checkFavorites(post(JSON.stringify({ ids: ["no-such-id", 1] })));
  assert.deepEqual(await checked.json(), { results: { "no-such-id": false } });
});
