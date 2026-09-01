import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

/* SOFTM-national-evaluation-tests 시작: 자동 생성된 전국 평가자료의 범위·중복·필수값 검증 (2026-08-28) */
const browserContext = vm.createContext({ console });
const source = readFileSync(new URL("../assets/data/national-evaluations.js", import.meta.url), "utf8");
const detailSource = readFileSync(new URL("../assets/data/national-details.js", import.meta.url), "utf8");
vm.runInContext(source, browserContext, { filename: "national-evaluations.js" });
vm.runInContext(detailSource, browserContext, { filename: "national-details.js" });

const dataset = browserContext.CARE_NATIONAL_EVALUATIONS;

test("전국 17개 시도의 주야간보호 평가기관을 제공한다", () => {
  assert.equal(Object.keys(dataset.regions).length, 17);
  assert.ok(dataset.records.length > 3000);
  assert.match(dataset.source.date, /^20\d{2}-\d{2}-\d{2}$/);
  assert.ok(dataset.records.every((record) => record.careType === "주야간보호"));
});

test("서울 25개 자치구가 모두 선택 가능하고 광진구만으로 제한되지 않는다", () => {
  assert.equal(dataset.regions["서울특별시"].length, 25);
  assert.ok(dataset.regions["서울특별시"].includes("강남구"));
  assert.ok(dataset.regions["서울특별시"].includes("광진구"));
  assert.ok(dataset.regions["서울특별시"].includes("중랑구"));
});

test("기관코드별 최신 평가 한 건만 남기고 평가등급과 총점을 보존한다", () => {
  const codes = dataset.records.map((record) => record.institutionCode);
  assert.equal(new Set(codes).size, codes.length);
  assert.ok(dataset.records.every((record) => ["A", "B", "C", "D", "E"].includes(record.evaluation.grade)));
  assert.ok(dataset.records.every((record) => Number.isFinite(record.evaluation.total)));
});

test("기관상세 정적자료에는 공공데이터포털 서비스키를 포함하지 않는다", () => {
  assert.equal(typeof browserContext.CARE_NATIONAL_DETAILS.records, "object");
  assert.equal(browserContext.CARE_NATIONAL_DETAILS.source.url, "https://www.data.go.kr/data/15058856/openapi.do");
  assert.doesNotMatch(detailSource, /serviceKey=|DATA_GO_KR_SERVICE_KEY/);
});
/* SOFTM-national-evaluation-tests 끝: 전국 탐색 데이터의 회귀 방지 (2026-08-28) */
