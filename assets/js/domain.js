/* SOFTM-classic-quality 시작: 파일 직접 실행을 지원하고 공단평가 정렬 규칙을 추가 (2026-08-28) */
(() => {
const {
  CARE_RATES_2026,
  DURATION_LABELS,
  GRADE_LABELS,
  HOME_CARE_LIMITS_2026,
  PRIORITY_LABELS
} = globalThis.CARE_DATA;

const DEFAULT_HOME = { lat: 37.5484, lng: 127.0822 };

/* SOFTM-evaluation-insight 시작: 공단 세부 평가를 강점과 방문 확인 질문으로 해석 (2026-08-28) */
const EVALUATION_AREAS = [
  { key: "operation", label: "기관운영", question: "직원 근속·교육과 실제 이용시간대의 근무인력을 확인하세요." },
  { key: "safety", label: "환경·안전", question: "낙상·응급·화재 대응 절차와 최근 사고 대응을 확인하세요." },
  { key: "rights", label: "권리보장", question: "신체억제·개인정보·고충처리 절차를 확인하세요." },
  { key: "process", label: "급여과정", question: "개별 욕구와 급여계획이 실제 하루 돌봄에 반영되는지 확인하세요." },
  { key: "results", label: "급여결과", question: "상태변화 기록과 보호자 공유 방식을 확인하세요." },
  { key: "respect", label: "수급자 존중", question: "어르신의 선택과 사생활을 존중하는지 현장에서 확인하세요." },
  { key: "service", label: "급여제공", question: "계획된 서비스가 빠짐없이 제공되고 기록되는지 확인하세요." }
];

function evaluationInsight(evaluation) {
  if (!evaluation) return null;
  const areas = EVALUATION_AREAS
    .map((area) => ({ ...area, score: evaluation[area.key] }))
    .filter((area) => Number.isFinite(area.score));
  if (!areas.length) return null;
  const strongest = areas.reduce((best, area) => area.score > best.score ? area : best);
  const attention = areas.reduce((lowest, area) => area.score < lowest.score ? area : lowest);
  return { strongest, attention, areas };
}
/* SOFTM-evaluation-insight 끝: 등급 하나의 과신을 막고 현장 검증 행동으로 연결 (2026-08-28) */

function haversineKm(from, to) {
  const radius = 6371;
  const toRadians = (degrees) => degrees * Math.PI / 180;
  const deltaLat = toRadians(to.lat - from.lat);
  const deltaLng = toRadians(to.lng - from.lng);
  const a = Math.sin(deltaLat / 2) ** 2
    + Math.cos(toRadians(from.lat)) * Math.cos(toRadians(to.lat)) * Math.sin(deltaLng / 2) ** 2;
  return radius * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function distanceFor(facility, home = DEFAULT_HOME) {
  if (facility.coordinateAnomaly) return Number.POSITIVE_INFINITY;
  return haversineKm(home, { lat: facility.lat, lng: facility.lng });
}

function isRecentSource(sourceDate, asOf = "2026-08-27", months = 18) {
  const start = new Date(`${sourceDate}T00:00:00+09:00`);
  const end = new Date(`${asOf}T00:00:00+09:00`);
  const threshold = new Date(end);
  threshold.setMonth(threshold.getMonth() - months);
  return start >= threshold;
}

function matchesFilters(facility, filters, query = "") {
  const normalizedQuery = query.trim().toLocaleLowerCase("ko-KR");
  if (normalizedQuery) {
    const haystack = `${facility.name} ${facility.address}`.toLocaleLowerCase("ko-KR");
    if (!haystack.includes(normalizedQuery)) return false;
  }

  for (const filter of filters) {
    if (filter === "topRated" && !["A", "B"].includes(facility.evaluation?.grade)) return false;
    if (filter === "qualityTotal85" && !(facility.evaluation?.total >= 85)) return false;
    if (filter === "safety85" && !(facility.evaluation?.safety >= 85)) return false;
    if (filter === "rights85" && !(facility.evaluation?.rights >= 85)) return false;
    if (filter === "balanced80") {
      const scores = evaluationInsight(facility.evaluation)?.areas.map((area) => area.score) || [];
      if (!scores.length || scores.some((score) => score < 80)) return false;
    }
    if (filter === "official" && !facility.sourceDate) return false;
    if (filter === "evaluation2024" && !(facility.evaluation?.date >= "2024-01-01")) return false;
  }

  return true;
}

/* SOFTM-region-quality-summary 시작: 지역 전체 공식평가를 동일한 공개 기준으로 집계 (2026-08-28) */
function summarizeEvaluationCoverage(facilities) {
  const records = Array.isArray(facilities) ? facilities : [];
  const evaluated = records.filter((facility) => facility.evaluation);
  const countByFilter = (filter) => records.filter((facility) => matchesFilters(facility, new Set([filter]))).length;
  const evaluationDates = evaluated.map((facility) => facility.evaluation.date).filter(Boolean).sort();
  return {
    total: records.length,
    evaluated: evaluated.length,
    missing: records.length - evaluated.length,
    topRated: countByFilter("topRated"),
    safety85: countByFilter("safety85"),
    rights85: countByFilter("rights85"),
    balanced80: countByFilter("balanced80"),
    evaluation2024: countByFilter("evaluation2024"),
    latestDate: evaluationDates.at(-1) || ""
  };
}
/* SOFTM-region-quality-summary 끝: 광고 순위와 무관한 지역 후보 규모를 투명하게 제공 (2026-08-28) */

/* SOFTM-decision-readiness 시작: 기관 품질점수와 분리된 가족의 확인 진행도를 계산 (2026-08-28) */
function summarizeDecisionReadiness({ evidenceViewed = false, isSaved = false, selectedChecks = [] } = {}) {
  const checks = selectedChecks instanceof Set ? selectedChecks : new Set(selectedChecks);
  const steps = [
    { id: "evidence", label: "공개근거 확인", complete: Boolean(evidenceViewed) },
    { id: "saved", label: "후보에 담기", complete: Boolean(isSaved) },
    { id: "operation", label: "현재 운영 확인", complete: checks.has("operation") },
    { id: "direct", label: "전화·방문 3개 확인", complete: checks.size >= 3 }
  ];
  const completed = steps.filter((step) => step.complete).length;
  const next = steps.find((step) => !step.complete) || null;
  return { completed, total: steps.length, steps, next, ready: completed === steps.length };
}
/* SOFTM-decision-readiness 끝: 높은 평가와 실제 결정 준비상태를 하나의 숫자로 합치지 않음 (2026-08-28) */

/* SOFTM-region-selection 시작: 저장값 오류가 있어도 특정 자치구가 아닌 시도 전체로 안전하게 복원 (2026-08-28) */
function resolveRegionSelection(saved, provinces, regions, fallbackProvince = "서울특별시") {
  const availableProvinces = Array.isArray(provinces) ? provinces : [];
  const province = saved?.province && availableProvinces.includes(saved.province)
    ? saved.province
    : availableProvinces.includes(fallbackProvince) ? fallbackProvince : availableProvinces[0] || "";
  const districts = Array.isArray(regions?.[province]) ? regions[province] : [];
  const district = saved?.province === province && (saved?.district === "전체" || districts.includes(saved?.district))
    ? saved.district
    : "전체";
  return { province, district };
}
/* SOFTM-region-selection 끝: 첫 진입과 잘못된 저장값에서 광진구 강제 선택 제거 (2026-08-28) */

function scoreFacility(facility, priorities = ["distance", "transport"]) {
  const distance = distanceFor(facility);
  return {
    score: null,
    reasons: [],
    distance
  };
}

function evaluationRank(facility) {
  return ({ A: 5, B: 4, C: 3, D: 2, E: 1 })[facility.evaluation?.grade] || 0;
}

function rankFacilities(facilities, priorities, sort = "fit") {
  const enriched = facilities.map((facility) => ({
    ...facility,
    match: scoreFacility(facility, priorities)
  }));

  return enriched.sort((a, b) => {
    if (sort === "quality") {
      return evaluationRank(b) - evaluationRank(a)
        || (b.evaluation?.total || 0) - (a.evaluation?.total || 0)
        || a.name.localeCompare(b.name, "ko");
    }
    if (sort === "evaluationDate") {
      return (b.evaluation?.date || "").localeCompare(a.evaluation?.date || "")
        || evaluationRank(b) - evaluationRank(a)
        || (b.evaluation?.total || 0) - (a.evaluation?.total || 0)
        || a.name.localeCompare(b.name, "ko");
    }
    if (sort === "distance") return a.match.distance - b.match.distance;
    if (sort === "name") return a.name.localeCompare(b.name, "ko");
    return a.name.localeCompare(b.name, "ko");
  });
}

function calculateMonthlyCost({
  grade = "3",
  duration = "8-10",
  days = 20,
  copayRate = 0.15,
  dailyNonBenefit = 5000
} = {}) {
  const safeDays = Math.min(31, Math.max(1, Number(days) || 1));
  const safeMeal = Math.max(0, Number(dailyNonBenefit) || 0);
  const safeCopay = Math.min(1, Math.max(0, Number(copayRate) || 0));
  const dailyRate = CARE_RATES_2026[duration]?.[grade];
  const monthlyLimit = HOME_CARE_LIMITS_2026[grade];

  if (!dailyRate || !monthlyLimit) {
    throw new Error("지원하지 않는 등급 또는 이용시간입니다.");
  }

  const benefitTotal = dailyRate * safeDays;
  const coveredBenefit = Math.min(benefitTotal, monthlyLimit);
  const excess = Math.max(0, benefitTotal - monthlyLimit);
  const copay = Math.round(coveredBenefit * safeCopay);
  const nonBenefit = safeMeal * safeDays;
  const total = copay + excess + nonBenefit;

  return {
    grade,
    gradeLabel: GRADE_LABELS[grade],
    duration,
    durationLabel: DURATION_LABELS[duration],
    days: safeDays,
    dailyRate,
    benefitTotal,
    monthlyLimit,
    coveredBenefit,
    excess,
    copayRate: safeCopay,
    copay,
    nonBenefit,
    total,
    limitRatio: Math.min(1, benefitTotal / monthlyLimit),
    overLimit: benefitTotal > monthlyLimit
  };
}

function summarizePriorities(priorities) {
  return priorities.map((priority) => PRIORITY_LABELS[priority]).filter(Boolean).join(" · ");
}

function formatWon(amount) {
  return `${Math.round(amount).toLocaleString("ko-KR")}원`;
}

function compactAddress(address) {
  return address.replace("서울특별시 광진구 ", "광진구 ");
}

function phoneHref(phone) {
  return `tel:${phone.replace(/[^0-9]/g, "")}`;
}

globalThis.CARE_DOMAIN = Object.freeze({
  DEFAULT_HOME,
  haversineKm,
  distanceFor,
  isRecentSource,
  evaluationInsight,
  matchesFilters,
  summarizeEvaluationCoverage,
  summarizeDecisionReadiness,
  resolveRegionSelection,
  scoreFacility,
  evaluationRank,
  rankFacilities,
  calculateMonthlyCost,
  summarizePriorities,
  formatWon,
  compactAddress,
  phoneHref
});
})();
/* SOFTM-classic-quality 끝: 브라우저 전역 도메인 기능과 평가 근거 정렬 제공 (2026-08-28) */
