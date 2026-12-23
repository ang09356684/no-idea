import assert from "node:assert/strict";
import { test } from "node:test";
import { typeFromCategory } from "@/lib/sync/classify";
import { parseEraDetail } from "@/lib/sync/era-ticket";
import { parseKham } from "@/lib/sync/kham";
import { parseTixcraft } from "@/lib/sync/tixcraft";
import {
  isServed,
  locateFromText,
  locateVenue,
  pickSessions,
  UNKNOWN_ADDRESS,
} from "@/lib/sync/venues";

const TODAY = "2026-12-23";

test("locateVenue：高雄的場館不會被當成台北", () => {
  assert.match(locateVenue("高雄流行音樂中心 海音館").address, /^高雄市/);
  assert.match(locateVenue("高雄國家體育場(世運主場館)").address, /^高雄市/);
  assert.match(locateVenue("台北流行音樂中心表演廳").address, /^臺北市南港區/);
  assert.match(locateVenue("臺中市政府文化局中山堂").address, /^臺中市北區/);
  assert.match(locateVenue("Zepp New Taipei").address, /^新北市/);
});

test("locateVenue：認不得就保留原文或標示不明，不猜縣市", () => {
  assert.deepEqual(locateVenue(""), { address: UNKNOWN_ADDRESS, district: "不限" });
  assert.deepEqual(locateVenue("某某展演空間"), { address: "某某展演空間", district: "不限" });
  assert.equal(locateVenue("臺北市政大樓親子劇場").district, "其他");
});

test("locateFromText：標題優先，巡演取服務範圍內的場館", () => {
  assert.match(locateFromText("周蕙 高雄巨蛋 演唱會", "台北小巨蛋售票處").address, /^高雄市/);
  assert.match(locateFromText("我的英雄學院", "高雄衛武營 … 台北國家音樂廳").address, /^臺北市/);
  assert.equal(locateFromText("CRAVITY CONCERT IN TAIPEI", "").address, "臺北市");
  assert.equal(locateFromText("BIGBANG IN KAOHSIUNG", "台北小巨蛋").address, "高雄市");
  assert.equal(locateFromText("某演唱會", "").address, UNKNOWN_ADDRESS);
});

test("isServed：排除服務範圍外，保留地點不明", () => {
  assert.equal(isServed("高雄市鳳山區"), false);
  assert.equal(isServed("新北市板橋區"), true);
  assert.equal(isServed(UNKNOWN_ADDRESS), true);
});

test("pickSessions：優先服務範圍內的未來場次，並合併同城市日期", () => {
  const s = (d: string, address: string) => ({ startDate: d, endDate: d, location: { address, district: "其他" } });
  const picked = pickSessions(
    [s("2026-12-01", "臺北市A"), s("2026-12-25", "高雄市B"), s("2027-01-02", "臺北市C"), s("2027-01-05", "臺北市C")],
    TODAY
  );
  assert.deepEqual(picked, { address: "臺北市C", district: "其他", startDate: "2027-01-02", endDate: "2027-01-05" });
  assert.equal(pickSessions([s("2026-12-01", "臺北市A")], TODAY), null);
});

test("typeFromCategory：電影、戲劇不再歸為音樂；商品不收", () => {
  assert.equal(typeFromCategory("電影", "鋼琴教師"), "movie");
  assert.equal(typeFromCategory("戲劇", "暗戀桃花源"), "theater");
  assert.equal(typeFromCategory("音樂", "巡迴演唱會"), "concert");
  assert.equal(typeFromCategory("音樂", "鋼琴獨奏會"), "music");
  assert.equal(typeFromCategory("親子類", "巧虎電影"), "movie");
  assert.equal(typeFromCategory("商品", "雞蛋糕"), null);
});

test("寬宏：圖片連結先出現也不會漏掉標題，略過商品", () => {
  const html = `
    <a href="https://kham.com.tw/x?PRODUCT_ID=P1#"><img src="b.jpg"></a>
    <a href="../UTK02/UTK0201_.aspx?PRODUCT_ID=P1"><img><p>演唱會 A&amp;B</p></a>
    <a href='../UTK02/UTK0201_.aspx?PRODUCT_ID=P2'>【2/26場次】B</a>
    <a href="../UTK02/UTK0201_.aspx?PRODUCT_ID=N1">商品-娃娃</a>`;
  assert.deepEqual(parseKham(html).map((i) => [i.title, i.link]), [
    ["演唱會 A&B", "https://www.kham.com.tw/application/UTK02/UTK0201_.aspx?PRODUCT_ID=P1"],
    ["【2/26場次】B", "https://www.kham.com.tw/application/UTK02/UTK0201_.aspx?PRODUCT_ID=P2"],
  ]);
});

test("年代：從詳情頁取分類與場次", () => {
  const html = `<title>年代售票 | 舞‧國界</title><p>首頁 &gt; 舞蹈類 分享</p>
    <td>2027/01/17(日)14:30</td><td>岡山文化中心演藝廳</td><td>500</td>`;
  assert.deepEqual(parseEraDetail(html, "L"), {
    title: "舞‧國界",
    category: "舞蹈類",
    sessions: [{ date: "2027/01/17", venue: "岡山文化中心演藝廳" }],
    link: "L",
  });
});

test("拓元：場館取自專屬欄位", () => {
  const html = `<a href="/activity/detail/27_x"><img src="https://static.tixcraft.com/images/activity/x.jpg"></a>
    <div class="date">2027/05/01 (Sat.)  ~ 2027/05/02 (Sun.) </div>
    <div><a href="/activity/detail/27_x">大巨蛋之夢 Tour</a></div>
    <div class="text-small text-med-light"> 高雄國家體育場 </div>`;
  const [item] = parseTixcraft(html);
  assert.equal(item.title, "大巨蛋之夢 Tour");
  assert.equal(item.venue, "高雄國家體育場");
});
