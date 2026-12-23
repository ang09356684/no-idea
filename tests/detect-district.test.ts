import assert from "node:assert/strict";
import { test } from "node:test";
import { addressCity, detectDistrict, normalizeDistrict } from "@/lib/districts";

test("detectDistrict：台中、同名行政區、沒有清單的縣市", () => {
  assert.equal(detectDistrict("406台中市北屯區文心路四段"), "北屯區");
  assert.equal(detectDistrict("臺中市中區綠川西街"), "中區");
  assert.equal(detectDistrict("臺中市大安區中山南路"), "大安區");
  assert.equal(detectDistrict("台北市信義區信義路二段194號"), "信義區");
  assert.equal(detectDistrict("宜蘭市中山路三段"), "宜蘭市");
  assert.equal(detectDistrict("宜蘭縣羅東鎮民權路"), "羅東鎮");
  assert.equal(detectDistrict("新北市板橋區文化路"), "板橋區");
  assert.equal(detectDistrict("大安區信義路四段"), "大安區");
  assert.equal(detectDistrict("臺北市南海路四十七號"), null);
});

test("addressCity：路名含其他縣市時，以地址開頭的縣市為準", () => {
  assert.equal(addressCity("桃園市中壢區台北路1號"), "桃園");
  assert.equal(addressCity("高雄市苓雅區臺中路1號"), "高雄");
});

test("normalizeDistrict：舊版存成「不限」的口袋名單會重新判斷", () => {
  assert.equal(normalizeDistrict("台中市西屯區台灣大道", "不限"), "臺中市西屯區");
  assert.equal(normalizeDistrict("全台各大影城", "不限"), "不限");
  assert.equal(normalizeDistrict("臺北市南海路四十七號", "其他"), "其他");
});
