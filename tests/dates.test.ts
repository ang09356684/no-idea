import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDateRange } from "@/lib/dates";

const TODAY = "2026-12-23";
const range = (text: string) => {
  const { startDate, endDate } = parseDateRange(text, TODAY);
  return [startDate, endDate];
};

test("有年份的各種寫法", () => {
  assert.deepEqual(range("2027/05/01 (Sat.)  ~ 2027/05/02 (Sun.)"), ["2027-05-01", "2027-05-02"]);
  assert.deepEqual(range("2026.12.24 - 2026.12.27"), ["2026-12-24", "2026-12-27"]);
  assert.deepEqual(range("展期：2026年11月7日至2027年11月14日"), ["2026-11-07", "2027-11-14"]);
  assert.deepEqual(range("2015/1/3"), ["2015-01-03", "2015-01-03"]);
});

test("無年份時取最近的年份，跨年時結束日進位", () => {
  assert.deepEqual(range("10/01 ~ 10/03"), ["2026-10-01", "2026-10-03"]);
  assert.deepEqual(range("01/04(一)"), ["2027-01-04", "2027-01-04"]);
  assert.deepEqual(range("12/25(五)-01/03(日)"), ["2026-12-25", "2027-01-03"]);
});

test("沒有日期", () => assert.deepEqual(range("4F 東側展區"), [undefined, undefined]));
