import assert from "node:assert/strict";
import { test } from "node:test";
import { decodeEntities, htmlToText } from "@/lib/html";
import { parseHuashan } from "@/lib/sync/huashan";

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
