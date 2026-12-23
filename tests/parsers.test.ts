import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeEntities, htmlToText } from "@/lib/html";
import { parseAtmovies } from "@/lib/sync/atmovies";
import { parseHuashan } from "@/lib/sync/huashan";
import { parseTixcraft } from "@/lib/sync/tixcraft";

test("decodeEntities 不會重複解碼", () => {
  assert.equal(decodeEntities("音樂會&amp;講座 &#x4E2D;&#25991;"), "音樂會&講座 中文");
  assert.equal(decodeEntities("&amp;lt;"), "&lt;");
  assert.equal(htmlToText("<p>a<script>x</script>&nbsp;<b>b</b></p>"), "a b");
});

test("華山：解析新版卡片，略過選單連結與外部場館", () => {
  const html = `
    <nav><a href="https://www.huashan1914.com/exhibition/menu">選單</a></nav>
    <article class="exhi-card"><a href="/exhibition/貓 樂園"><img src="/_ipx/w_1&amp;q_80/https://files.huashan1914.com/a.jpg">
      <time>2026.12.24 - 2026.12.27</time><h3> 貓樂園&amp;市集 </h3></a></article>
    <article class="exhi-card"><a href="/umaytheater/performance/x"><time>2026.12.24 - 2026.12.24</time><h3>戲</h3></a></article>`;
  assert.deepEqual(parseHuashan(html), [
    {
      title: "貓樂園&市集",
      dateRange: "2026.12.24 - 2026.12.27",
      link: "https://www.huashan1914.com/exhibition/%E8%B2%93%20%E6%A8%82%E5%9C%92",
      imageUrl: "https://files.huashan1914.com/a.jpg",
    },
  ]);
});

test("開眼：日期屬於自己這部，不是上一部", () => {
  const li = (id: string, title: string, info: string) =>
    `<li><a href="/movie/${id}/"> ${title} </a> <span class="runtime"> ${info} </span></li>`;
  const html =
    li("fa1", "神隱少女", '2022/9/8 (125分) <img src="/images/cer_G.gif">') +
    li("fb2", "戴帽子的貓", '2026/12/4 (107分) <img src="/images/cer_P.gif">') +
    li("fc3", "沒有日期的片", "") +
    li("fd4", "沙丘", "2026/12/15");
  assert.deepEqual(
    parseAtmovies(html).map((m) => [m.title, m.releaseDate, m.duration, m.rating]),
    [
      ["神隱少女", "2022-09-08", "125", "G"],
      ["戴帽子的貓", "2026-12-04", "107", "P"],
      ["沒有日期的片", undefined, undefined, undefined],
      ["沙丘", "2026-12-15", undefined, undefined],
    ]
  );
});

test("拓元：缺場館的卡片不會借用下一張的", () => {
  const card = (id: string, title: string, venue: string) =>
    `<a href="/activity/detail/${id}"><img></a><div>2027/05/01 (Sat.)</div>
     <a href="/activity/detail/${id}">${title}</a>${venue}`;
  const html = card("a", "第一場演唱會", "") + card("b", "第二場演唱會", '<div class="text-med-light">台北小巨蛋</div>');
  assert.deepEqual(parseTixcraft(html).map((i) => i.venue), ["", "台北小巨蛋"]);
});
