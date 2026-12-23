import assert from "node:assert/strict";
import { test } from "node:test";
import { parseOpentixDetail } from "@/lib/sync/opentix";

test("OPENTIX：從 JSON-LD 取日期與地址", () => {
  const ld = {
    "@type": "Event",
    name: "講座&amp;音樂會",
    startDate: "2027-01-02T19:30:00",
    endDate: "2027-01-02T21:00:00",
    location: { name: "國家音樂廳", address: { addressLocality: "臺北市", streetAddress: "中正區中山南路21-1號" } },
  };
  const html = `<span>類別：</span><b>音樂</b><script type="application/ld+json">${JSON.stringify(ld)}</script><script type="application/ld+json">{bad</script>`;
  assert.deepEqual(parseOpentixDetail(html, "L"), {
    title: "講座&音樂會",
    category: "音樂",
    sessions: [{ startDate: "2027-01-02", endDate: "2027-01-02", venue: "國家音樂廳", city: "臺北市", street: "中正區中山南路21-1號" }],
    link: "L",
  });
  assert.equal(parseOpentixDetail("<title>x</title>", "L"), null);
});
