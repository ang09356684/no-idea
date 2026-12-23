import assert from "node:assert/strict";
import { test } from "node:test";
import {
  addressCity,
  districtDisplay,
  normalizeDistrict,
  placeDistrictKey,
} from "@/lib/districts";

test("normalizeDistrict 產生「縣市+區」複合鍵", () => {
  assert.equal(normalizeDistrict("臺北市大安區新生南路", "大安區"), "臺北市大安區");
  assert.equal(normalizeDistrict("台中市大安區中山路", "大安區"), "臺中市大安區");
  assert.equal(normalizeDistrict("宜蘭縣宜蘭市中山路", "其他"), "宜蘭縣宜蘭市");
});

test("normalizeDistrict 判不出時回「其他」或原值", () => {
  assert.equal(normalizeDistrict("臺北市", "其他"), "其他");
  assert.equal(normalizeDistrict("全台各大影城", "不限"), "不限");
});

test("addressCity / placeDistrictKey / districtDisplay", () => {
  assert.equal(addressCity("高雄市鳳山區三多一路1號"), "高雄");
  assert.equal(addressCity("全台各大影城"), null);
  assert.equal(placeDistrictKey("臺北市大安區"), "臺北市大安區");
  assert.equal(placeDistrictKey("不限"), null);
  assert.equal(districtDisplay("臺中市西屯區"), "西屯區");
});
