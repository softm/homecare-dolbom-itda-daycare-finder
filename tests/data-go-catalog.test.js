import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/* SOFTM-data-go-catalog-tests 시작: 키워드·유형별 전 페이지 조사와 핵심 선정 검증 (2026-08-28) */
const source = readFileSync(new URL("../docs/data-go-catalog.json", import.meta.url), "utf8");
const catalog = JSON.parse(source);
const query = (keyword, type) => catalog.querySummary.find((item) => item.keyword === keyword && item.type === type);

test("사용자가 제시한 장기요양 588·23·125건을 모든 페이지에서 수집한다", () => {
  assert.equal(query("장기요양", "FILE").total, 588);
  assert.equal(query("장기요양", "API").total, 23);
  assert.equal(query("장기요양", "LINKED").total, 125);
  assert.ok(catalog.querySummary.every((item) => item.collected === item.total));
  assert.ok(catalog.querySummary.every((item) => item.collectedPages === item.totalPages));
});

test("16개 추가·핵심 검색어와 세 가지 데이터 유형을 빠짐없이 조사한다", () => {
  assert.equal(catalog.keywords.length, 16);
  assert.deepEqual(catalog.dataTypes, ["FILE", "API", "LINKED"]);
  assert.equal(catalog.querySummary.length, 48);
  assert.equal(catalog.rawResultCount, catalog.querySummary.reduce((sum, item) => sum + item.collected, 0));
  assert.ok(catalog.uniqueDatasetCount > 1800);
});

test("전국 시설·평가·검색·상세·치매급여 5개를 핵심자료로 선정한다", () => {
  const coreIds = new Set(catalog.datasets.filter((dataset) => dataset.tier === "core").map((dataset) => dataset.id));
  assert.deepEqual([...coreIds].sort(), ["15058856", "15059029", "15104801", "15124763", "15145962"]);
  const urls = catalog.datasets.map((dataset) => dataset.url);
  assert.equal(new Set(urls).size, urls.length);
  assert.equal(Object.values(catalog.tierCounts).reduce((sum, count) => sum + count, 0), catalog.uniqueDatasetCount);
});

test("카탈로그에는 서비스키나 로컬 절대경로를 저장하지 않는다", () => {
  assert.doesNotMatch(source, /serviceKey=|DATA_GO_KR_SERVICE_KEY|\/Users\/softm\/Work/);
});
/* SOFTM-data-go-catalog-tests 끝: 검색 재현성과 인증정보 비포함 회귀 방지 (2026-08-28) */
