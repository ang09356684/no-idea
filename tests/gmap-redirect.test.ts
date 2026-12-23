import assert from "node:assert/strict";
import { afterEach, mock, test } from "node:test";
import { POST } from "@/app/api/pocket-list/parse-gmap/route";
import { isAllowedGmapUrl } from "@/lib/gmap-parse";

const SHORT = "https://maps.app.goo.gl/abc";
const PLACE = "https://www.google.com/maps/place/x";
const PAGE = '<meta property="og:title" content="鼎泰豐 A&amp;B · 台北市信義區松高路19號">';

/** 以「網址 → 回應」模擬網路，並記錄實際連過的網址 */
function mockFetch(routes: Record<string, () => Response>): string[] {
  const visited: string[] = [];
  mock.method(globalThis, "fetch", async (input: URL | string) => {
    const url = String(input);
    visited.push(url);
    const route = routes[url];
    if (!route) throw new Error(`unexpected fetch ${url}`);
    return route();
  });
  return visited;
}
const redirect = (to: string) => () => new Response(null, { status: 302, headers: { location: to } });
const parse = (url: string) =>
  POST(new Request("http://localhost/api", { method: "POST", body: JSON.stringify({ url }) }));

afterEach(() => mock.restoreAll());

test("正常短網址：跟著轉址取得名稱與地址", async () => {
  const visited = mockFetch({
    [SHORT]: redirect("https://maps.google.com/maps/place/x"),
    "https://maps.google.com/maps/place/x": redirect("/maps/place/y"),
    "https://maps.google.com/maps/place/y": redirect(PLACE),
    [PLACE]: () => new Response(PAGE),
  });
  const res = await parse(SHORT);
  const body = await res.json();
  assert.equal(res.status, 200);
  assert.equal(body.address, "台北市信義區松高路19號");
  assert.equal(body.resolvedUrl, PLACE);
  assert.equal(visited.length, 4);
});

test("轉址到允許清單外（內網、其他網站）不會連過去", async () => {
  for (const target of [
    "http://169.254.169.254/latest/meta-data/",
    "http://localhost:3000/",
    "https://evil.example/",
    "https://www.google.com.evil.example/maps",
    "https://www.google.com:8443/maps",
    "file:///etc/passwd",
  ]) {
    const visited = mockFetch({ [SHORT]: redirect(target) });
    const res = await parse(SHORT);
    assert.equal(res.status, 502, target);
    assert.deepEqual(visited, [SHORT], target);
    mock.restoreAll();
  }
});

test("轉址迴圈有次數上限", async () => {
  const visited = mockFetch({ [SHORT]: redirect(SHORT) });
  assert.equal((await parse(SHORT)).status, 502);
  assert.equal(visited.length, 6);
});

test("isAllowedGmapUrl", () => {
  assert.equal(isAllowedGmapUrl(new URL("https://share.google/x")), true);
  assert.equal(isAllowedGmapUrl(new URL("https://user:pw@www.google.com/maps")), false);
  assert.equal(isAllowedGmapUrl(new URL("ftp://www.google.com/maps")), false);
});
