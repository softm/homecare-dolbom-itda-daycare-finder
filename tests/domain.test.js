import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import vm from "node:vm";

/* SOFTM-classic-tests 시작: 브라우저용 분리 JS를 그대로 실행해 도메인 기능을 검증 (2026-08-28) */
const browserContext = vm.createContext({ console });
const dataSource = readFileSync(new URL("../assets/js/data.js", import.meta.url), "utf8");
const domainSource = readFileSync(new URL("../assets/js/domain.js", import.meta.url), "utf8");
vm.runInContext(dataSource, browserContext, { filename: "data.js" });
vm.runInContext(domainSource, browserContext, { filename: "domain.js" });

const { FACILITIES, QUALITY_CHECKS } = browserContext.CARE_DATA;
const {
  calculateMonthlyCost,
  evaluationInsight,
  matchesFilters,
  rankFacilities,
  resolveRegionSelection,
  scoreFacility,
  summarizeDecisionReadiness,
  summarizeEvaluationCoverage
} = browserContext.CARE_DOMAIN;
/* SOFTM-classic-tests 끝: file:// 실행 구조와 동일한 전역 의존성 사용 (2026-08-28) */

test("광진구 공식 기본정보 13곳이 들어 있다", () => {
  assert.equal(FACILITIES.length, 13);
  assert.ok(FACILITIES.every((facility) => facility.sourceDate === "2025-03-11"));
  assert.ok(FACILITIES.every((facility) => facility.lat && facility.lng && facility.phone));
});

/* SOFTM-quality-tests 시작: 공식 평가 연결·필터·정렬을 검증 (2026-08-28) */
test("광진구 주야간보호 공식 평가 9곳이 기관명과 급여종류 기준으로 연결된다", () => {
  const evaluated = FACILITIES.filter((facility) => facility.evaluation);
  assert.equal(evaluated.length, 9);
  assert.ok(evaluated.every((facility) => facility.evaluation.careType === "주야간보호"));
  assert.ok(evaluated.every((facility) => ["A", "B", "C", "D", "E"].includes(facility.evaluation.grade)));
});

test("공단평가 A·B 필터는 우수평가 공개기관만 남긴다", () => {
  const matched = FACILITIES.filter((facility) => matchesFilters(facility, new Set(["topRated"])));
  assert.ok(matched.length > 0);
  assert.ok(matched.every((facility) => ["A", "B"].includes(facility.evaluation.grade)));
});

test("공단평가 높은순은 등급을 우선하고 같은 등급에서는 총점이 높다", () => {
  const ranked = rankFacilities(FACILITIES, ["distance"], "quality");
  assert.equal(ranked[0].evaluation.grade, "A");
  assert.ok(ranked[0].evaluation.total >= ranked[1].evaluation.total);
  assert.equal(ranked.at(-1).evaluation, undefined);
});

/* SOFTM-evaluation-insight-tests 시작: 세부 평가 필터와 방문 우선확인 해석 검증 (2026-08-28) */
test("안전·권리·총점·균형 기준으로 공식 평가 후보를 좁힌다", () => {
  const filters = new Set(["qualityTotal85", "safety85", "rights85", "balanced80"]);
  const matched = FACILITIES.filter((facility) => matchesFilters(facility, filters));
  assert.ok(matched.length > 0);
  assert.ok(matched.every((facility) => facility.evaluation.total >= 85));
  assert.ok(matched.every((facility) => facility.evaluation.safety >= 85));
  assert.ok(matched.every((facility) => facility.evaluation.rights >= 85));
  assert.ok(matched.every((facility) => evaluationInsight(facility.evaluation).areas.every((area) => area.score >= 80)));
});

test("가장 낮은 평가영역을 방문 우선질문으로 돌려준다", () => {
  const facility = FACILITIES.find((item) => item.id === "thelove-daycare");
  const insight = evaluationInsight(facility.evaluation);
  assert.equal(insight.attention.label, "기관운영");
  assert.equal(insight.attention.score, 48.68);
  assert.match(insight.attention.question, /근무인력/);
  assert.equal(insight.strongest.label, "환경·안전");
});

test("파일 갱신일이 아니라 기관 평가일로 최신 후보를 필터·정렬한다", () => {
  const matched = FACILITIES.filter((facility) => matchesFilters(facility, new Set(["evaluation2024"])));
  assert.ok(matched.length > 0);
  assert.ok(matched.every((facility) => facility.evaluation.date >= "2024-01-01"));
  const ranked = rankFacilities(FACILITIES, ["distance"], "evaluationDate");
  for (let index = 1; index < ranked.length; index += 1) {
    assert.ok((ranked[index - 1].evaluation?.date || "") >= (ranked[index].evaluation?.date || ""));
  }
});

test("지역 평가현황은 미공개 기관을 분리하고 각 후보 기준의 실제 개수를 센다", () => {
  const summary = summarizeEvaluationCoverage(FACILITIES);
  assert.equal(summary.total, 13);
  assert.equal(summary.evaluated, 9);
  assert.equal(summary.missing, 4);
  assert.equal(summary.topRated, FACILITIES.filter((facility) => matchesFilters(facility, new Set(["topRated"]))).length);
  assert.equal(summary.balanced80, FACILITIES.filter((facility) => matchesFilters(facility, new Set(["balanced80"]))).length);
  assert.match(summary.latestDate, /^20\d{2}-\d{2}-\d{2}$/);
});

test("저장 지역이 없거나 잘못되면 광진구가 아닌 서울 전체에서 시작한다", () => {
  const regions = { "서울특별시": ["강남구", "광진구"], "부산광역시": ["해운대구"] };
  const plain = (value) => JSON.parse(JSON.stringify(value));
  assert.deepEqual(plain(resolveRegionSelection(null, ["서울특별시", "부산광역시"], regions)), { province: "서울특별시", district: "전체" });
  assert.deepEqual(plain(resolveRegionSelection({ province: "부산광역시", district: "해운대구" }, ["서울특별시", "부산광역시"], regions)), { province: "부산광역시", district: "해운대구" });
  assert.deepEqual(plain(resolveRegionSelection({ province: "서울특별시", district: "없는구" }, ["서울특별시", "부산광역시"], regions)), { province: "서울특별시", district: "전체" });
});

test("좋은 기관 확인표는 평가뿐 아니라 현재 운영 여부를 별도로 확인한다", () => {
  assert.equal(QUALITY_CHECKS.length, 9);
  const operationCheck = QUALITY_CHECKS.find((item) => item.id === "operation");
  assert.match(operationCheck.question, /현재 운영/);
  assert.match(operationCheck.question, /주야간보호/);
});

test("결정 준비는 기관 품질점수 대신 가족의 네 가지 확인 행동만 센다", () => {
  const pending = summarizeDecisionReadiness({ evidenceViewed: true, isSaved: true, selectedChecks: ["operation", "staffing", "respect"] });
  assert.equal(pending.completed, 4);
  assert.equal(pending.total, 4);
  assert.equal(pending.ready, true);
  assert.deepEqual(JSON.parse(JSON.stringify(pending.steps.map((step) => step.id))), ["evidence", "saved", "operation", "direct"]);

  const empty = summarizeDecisionReadiness();
  assert.equal(empty.completed, 0);
  assert.equal(empty.next.id, "evidence");
});
/* SOFTM-evaluation-insight-tests 끝: 높은 점수와 확인할 약점을 함께 제공 (2026-08-28) */
/* SOFTM-quality-tests 끝: 좋은 기관 근거 정렬 회귀 방지 (2026-08-28) */

test("2026년 3등급 8~10시간 월 20일 비용을 계산한다", () => {
  const result = calculateMonthlyCost({
    grade: "3",
    duration: "8-10",
    days: 20,
    copayRate: 0.15,
    dailyNonBenefit: 5000
  });
  assert.equal(result.dailyRate, 59640);
  assert.equal(result.benefitTotal, 1192800);
  assert.equal(result.copay, 178920);
  assert.equal(result.nonBenefit, 100000);
  assert.equal(result.total, 278920);
  assert.equal(result.monthlyLimit, 1528200);
  assert.equal(result.overLimit, false);
});

test("월 한도 초과분은 전액 부담으로 더한다", () => {
  const result = calculateMonthlyCost({
    grade: "cognitive",
    duration: "8-10",
    days: 20,
    copayRate: 0.15,
    dailyNonBenefit: 0
  });
  assert.equal(result.benefitTotal, 1127200);
  assert.equal(result.monthlyLimit, 676320);
  assert.equal(result.excess, 450880);
  assert.equal(result.copay, 101448);
  assert.equal(result.total, 552328);
  assert.equal(result.overLimit, true);
});

test("가족 생활조건은 미확인 운영 예시를 품질점수로 만들지 않는다", () => {
  const facility = FACILITIES.find((item) => item.id === "aplus-gwangjin");
  const match = scoreFacility(facility, ["dementia", "transport", "saturday"]);
  assert.equal(match.score, null);
  assert.deepEqual(JSON.parse(JSON.stringify(match.reasons)), []);
  assert.ok(Number.isFinite(match.distance));
});

test("가까운 거리순 정렬은 거리가 증가하는 순서다", () => {
  const ranked = rankFacilities(FACILITIES, ["distance"], "distance");
  for (let index = 1; index < ranked.length; index += 1) {
    assert.ok(ranked[index - 1].match.distance <= ranked[index].match.distance);
  }
});
