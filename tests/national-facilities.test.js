import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

/* SOFTM-national-facility-tests 시작: 전국 시설현황·정원·인력·평가 결합 통계 검증 (2026-08-28) */
const browserContext = vm.createContext({ console });
const facilitySource = readFileSync(new URL("../assets/data/national-facilities.js", import.meta.url), "utf8");
const evaluationSource = readFileSync(new URL("../assets/data/national-evaluations.js", import.meta.url), "utf8");
vm.runInContext(facilitySource, browserContext, { filename: "national-facilities.js" });
vm.runInContext(evaluationSource, browserContext, { filename: "national-evaluations.js" });

const dataset = browserContext.CARE_NATIONAL_FACILITIES;
const evaluations = browserContext.CARE_NATIONAL_EVALUATIONS;

test("전국 17개 시도 5,929개 주야간보호 시설을 중복 없이 제공한다", () => {
  assert.equal(dataset.records.length, 5929);
  assert.equal(Object.keys(dataset.regions).length, 17);
  assert.equal(dataset.regions["서울특별시"].length, 25);
  assert.ok(!Object.hasOwn(dataset.regions, ""));
  const codes = dataset.records.map((record) => record.institutionCode);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(dataset.records.every((record) => record.province && record.name && record.address));
  assert.ok(dataset.records.every((record) => record.careTypes.every((careType) => ["B03", "C03"].includes(careType.code))));
});

test("정원·인력 공개범위와 0명 원문값을 별도 집계한다", () => {
  assert.equal(dataset.stats.capacityPublishedCount, 5751);
  assert.equal(dataset.stats.staffingPublishedCount, 5928);
  assert.equal(dataset.stats.zeroCapacityCount, 55);
  assert.equal(dataset.records.filter((record) => record.capacityPublished).length, 5751);
  assert.equal(dataset.records.filter((record) => record.staffingPublished).length, 5928);
  assert.equal(dataset.records.filter((record) => record.capacityPublished && record.capacity === 0).length, 55);
  assert.match(dataset.source.limits, /품질을 보증하지 않음/);
});

test("평가 3,944곳 중 최신 시설현황과 기관코드가 일치하는 3,383곳만 결합한다", () => {
  const facilityCodes = new Set(dataset.records.map((record) => record.institutionCode));
  const evaluationCodes = new Set(evaluations.records.map((record) => record.institutionCode));
  const matched = [...evaluationCodes].filter((code) => facilityCodes.has(code));
  assert.equal(evaluationCodes.size, 3944);
  assert.equal(matched.length, 3383);
  assert.equal(dataset.stats.facilityWithoutPublishedEvaluationCount, 2546);
  assert.equal(dataset.stats.evaluationWithoutLatestFacilityCount, 561);
  assert.equal(dataset.stats.evaluationMatchedCount + dataset.stats.facilityWithoutPublishedEvaluationCount, dataset.stats.facilityCount);
});
/* SOFTM-national-facility-tests 끝: 평가 미공개를 0점 처리하지 않는 전국 모수 회귀 방지 (2026-08-28) */
