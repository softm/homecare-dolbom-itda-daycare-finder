/* SOFTM-good-facility 시작: 공단 평가·가족 적합·방문 확인을 한 흐름으로 연결 (2026-08-28) */
(() => {
const {
  FACILITIES,
  FILTER_LABELS,
  PROVINCES,
  QUALITY_CHECKS,
  SEOUL_DISTRICTS
} = globalThis.CARE_DATA;
const {
  calculateMonthlyCost,
  compactAddress,
  evaluationInsight,
  formatWon,
  matchesFilters,
  phoneHref,
  rankFacilities,
  resolveRegionSelection,
  summarizeDecisionReadiness,
  summarizeEvaluationCoverage,
  summarizePriorities
} = globalThis.CARE_DOMAIN;
const { createCareMap } = globalThis.CARE_MAP;
const NATIONAL_EVALUATIONS = globalThis.CARE_NATIONAL_EVALUATIONS || { records: [], regions: {}, source: {} };
const NATIONAL_DIRECTORY = globalThis.CARE_NATIONAL_FACILITIES || { records: [], regions: {}, source: {}, stats: {} };
const NATIONAL_DETAILS = globalThis.CARE_NATIONAL_DETAILS || { records: {}, source: {} };

/* SOFTM-national-directory 시작: 전국 시설현황 5,929곳에 평가·광진구 지도정보를 기관코드로 보강 (2026-08-28) */
const EVALUATION_BY_CODE = new Map(NATIONAL_EVALUATIONS.records.map((record) => [record.institutionCode, record]));
const LOCAL_DETAIL_BY_CODE = new Map(FACILITIES.filter((facility) => facility.evaluation?.institutionCode)
  .map((facility) => [facility.evaluation.institutionCode, facility]));
const LOCAL_DETAIL_BY_NAME = new Map(FACILITIES.map((facility) => [normalizeFacilityName(facility.name), facility]));
const NATIONAL_FACILITIES = NATIONAL_DIRECTORY.records.map((record) => {
  const evaluationRecord = EVALUATION_BY_CODE.get(record.institutionCode) || null;
  const localDetail = LOCAL_DETAIL_BY_CODE.get(record.institutionCode)
    || (record.province === "서울특별시" && record.district === "광진구" ? LOCAL_DETAIL_BY_NAME.get(normalizeFacilityName(record.name)) : null)
    || null;
  const officialDetail = NATIONAL_DETAILS.records[record.institutionCode] || null;
  return {
    id: `nhis-${record.rawInstitutionCode}`,
    institutionCode: record.institutionCode,
    name: officialDetail?.name || record.name,
    province: record.province,
    district: record.district,
    address: localDetail?.address || record.address,
    phone: officialDetail?.phone || localDetail?.phone || "",
    lat: Number.isFinite(localDetail?.lat) ? localDetail.lat : null,
    lng: Number.isFinite(localDetail?.lng) ? localDetail.lng : null,
    coordinateAnomaly: localDetail ? Boolean(localDetail.coordinateAnomaly) : true,
    operator: evaluationRecord?.operator || localDetail?.operator || "미연동",
    sourceDate: NATIONAL_DIRECTORY.source.date,
    dataCoverage: localDetail ? "facility-with-map" : "facility-record",
    officialDetail,
    evaluation: evaluationRecord ? { ...evaluationRecord.evaluation, institutionCode: record.institutionCode, careType: evaluationRecord.careType } : null,
    designatedDate: record.designatedDate,
    establishedDate: record.establishedDate,
    capacity: record.capacity,
    capacityPublished: record.capacityPublished,
    staffing: record.staffing,
    staffingPublished: record.staffingPublished,
    careTypes: record.careTypes,
    demo: localDetail?.demo || { slots: 0, hours: "확인 필요", saturday: false, transport: false, size: "확인 필요", features: [], programs: [], meal: 0, response: "센터 확인 전" },
    colors: evaluationColors(evaluationRecord?.evaluation?.grade)
  };
});
const FACILITY_BY_ID = new Map(NATIONAL_FACILITIES.map((facility) => [facility.id, facility]));
/* SOFTM-national-directory 끝: 평가 미공개 기관도 0점 처리 없이 전국 후보에 포함 (2026-08-28) */

function normalizeFacilityName(value) {
  return String(value || "").normalize("NFKC").replace(/\s+/g, "").replace(/[()·.,]/g, "").toLocaleLowerCase("ko-KR");
}

function evaluationColors(grade) {
  return ({
    A: ["#b77a18", "#f4d681"],
    B: ["#386f8d", "#a9d5e8"],
    C: ["#7e654e", "#d9bd9e"],
    D: ["#766d68", "#cfc4bd"],
    E: ["#70504b", "#c99589"]
  })[grade] || ["#49665b", "#b9ccc4"];
}

const $ = (selector, scope = document) => scope.querySelector(selector);
const $$ = (selector, scope = document) => [...scope.querySelectorAll(selector)];

const initialRegion = loadRegionSelection();

const state = {
  province: initialRegion.province,
  district: initialRegion.district,
  pendingProvince: initialRegion.province,
  pendingDistrict: initialRegion.district,
  query: "",
  filters: new Set(),
  priorities: loadPriorities(),
  sort: "quality",
  selectedId: null,
  compareIds: loadComparedFacilities(),
  evidenceViewedIds: loadEvidenceViewedFacilities(),
  mapBounds: null,
  mobileView: "list"
};

let visibleFacilities = [];
let toastTimer;
let careMap = {
  update() {}, fit() {}, focus() {}, invalidate() {}, getBounds() { return null; }
};

initialize();

function initialize() {
  populateRegionPicker();
  bindDialogControls();
  bindSearchAndSort();
  bindFilters();
  bindCareFit();
  bindCalculator();
  bindFacilityList();
  bindComparison();
  bindPartnerForm();
  bindMobileView();
  bindMapControls();
  render();

  const startMap = () => {
    careMap = createCareMap("careMap", {
      onSelect: selectFacility,
      onMove: () => $("#mapResearchButton").classList.add("is-visible")
    });
    requestAnimationFrame(() => {
      careMap.invalidate();
      renderMap(true);
    });
  };

  if (document.readyState === "complete") startMap();
  else window.addEventListener("load", startMap, { once: true });
}

function loadPriorities() {
  try {
    const saved = JSON.parse(localStorage.getItem("care-fit-priorities") || "null");
    return Array.isArray(saved) && saved.length ? saved : ["distance", "transport"];
  } catch {
    return ["distance", "transport"];
  }
}

/* SOFTM-saved-region 시작: 첫 화면은 서울 전체, 이후에는 마지막으로 적용한 유효 지역 유지 (2026-08-28) */
function loadRegionSelection() {
  try {
    const saved = JSON.parse(localStorage.getItem("care-selected-region") || "null");
    return resolveRegionSelection(saved, PROVINCES, NATIONAL_DIRECTORY.regions);
  } catch {
    return resolveRegionSelection(null, PROVINCES, NATIONAL_DIRECTORY.regions);
  }
}

function saveRegionSelection() {
  try {
    localStorage.setItem("care-selected-region", JSON.stringify({ province: state.province, district: state.district }));
    return true;
  } catch {
    return false;
  }
}
/* SOFTM-saved-region 끝: 특정 자치구 기본값 대신 사용자가 고른 전국 지역 맥락 보존 (2026-08-28) */

/* SOFTM-saved-shortlist 시작: 가족이 고른 비교 후보를 새로고침 뒤에도 유지 (2026-08-28) */
function loadComparedFacilities() {
  try {
    const saved = JSON.parse(localStorage.getItem("care-compare-facilities") || "[]");
    return new Set(Array.isArray(saved) ? saved.filter((id) => FACILITY_BY_ID.has(id)).slice(0, 3) : []);
  } catch {
    return new Set();
  }
}

function saveComparedFacilities() {
  try {
    localStorage.setItem("care-compare-facilities", JSON.stringify([...state.compareIds]));
    return true;
  } catch {
    return false;
  }
}
/* SOFTM-saved-shortlist 끝: 기관코드 기반 최대 3곳 후보 저장 (2026-08-28) */

/* SOFTM-evidence-viewed 시작: 공단근거를 실제로 연 후보를 품질점수와 별도 저장 (2026-08-28) */
function loadEvidenceViewedFacilities() {
  try {
    const saved = JSON.parse(localStorage.getItem("care-evidence-viewed") || "[]");
    return new Set(Array.isArray(saved) ? saved.filter((id) => FACILITY_BY_ID.has(id)) : []);
  } catch {
    return new Set();
  }
}

function markEvidenceViewed(facilityId) {
  state.evidenceViewedIds.add(facilityId);
  try {
    localStorage.setItem("care-evidence-viewed", JSON.stringify([...state.evidenceViewedIds]));
  } catch {
    // 저장이 제한되어도 현재 화면의 결정 준비 흐름은 유지합니다.
  }
}
/* SOFTM-evidence-viewed 끝: 평가 유무가 아니라 사용자의 근거 확인 행동을 기록 (2026-08-28) */

function getRegionFacilities() {
  return NATIONAL_FACILITIES.filter((facility) => facility.province === state.province
    && (state.district === "전체" || facility.district === state.district));
}

function hasDetailedRegion() {
  if (state.district === "전체") return false;
  return NATIONAL_FACILITIES.some((facility) => facility.province === state.province
    && facility.district === state.district
    && !facility.coordinateAnomaly && Number.isFinite(facility.lat) && Number.isFinite(facility.lng));
}

function getVisibleFacilities() {
  const filtered = getRegionFacilities().filter((facility) => {
    if (!matchesFilters(facility, state.filters, state.query)) return false;
    if (state.mapBounds && Number.isFinite(facility.lat) && Number.isFinite(facility.lng) && !state.mapBounds.contains([facility.lat, facility.lng])) return false;
    return true;
  });
  return rankFacilities(filtered, state.priorities, state.sort);
}

function render({ fitMap = false } = {}) {
  visibleFacilities = getVisibleFacilities();
  renderRegionContext();
  if (!state.selectedId || !visibleFacilities.some((facility) => facility.id === state.selectedId)) {
    state.selectedId = visibleFacilities[0]?.id || null;
  }

  $("#resultCount").textContent = visibleFacilities.length;
  $("#filterResultPreview").textContent = `${visibleFacilities.length}곳`;
  renderFacilityList();
  renderMap(fitMap);
  renderFilterState();
  renderCompareBar();
}

/* SOFTM-region-coverage 시작: 선택 지역별 실제 제공 범위와 사용할 수 있는 정렬·필터를 즉시 안내 (2026-08-28) */
function renderRegionContext() {
  const detailed = hasDetailedRegion();
  const regionFacilities = getRegionFacilities();
  const qualitySummary = summarizeEvaluationCoverage(regionFacilities);
  const mappedCount = regionFacilities.filter((facility) => !facility.coordinateAnomaly && Number.isFinite(facility.lat) && Number.isFinite(facility.lng)).length;
  const regionLabel = `${state.province} ${state.district}`;
  $("#finderEyebrow").textContent = `${regionLabel} · 주야간보호`;
  $("#selectedRegionLabel").textContent = regionLabel;
  $("#finderDescription").textContent = detailed
    ? `전국 ${NATIONAL_FACILITIES.length.toLocaleString("ko-KR")}곳의 공단 시설현황과 이 지역 지도 보강정보를 보며, 전화할 후보 3곳을 준비하세요.`
    : "공단 공개평가, 우리 가족 생활조건, 전화·방문 확인을 섞지 않고 보여드립니다.";
  $("#searchInput").placeholder = detailed ? "센터명 또는 동 이름 검색" : "센터명 검색";
  $("#dataNoteTitle").textContent = detailed
    ? `공단 시설현황 ${regionFacilities.length.toLocaleString("ko-KR")}곳 · 평가 ${qualitySummary.evaluated.toLocaleString("ko-KR")}곳 · 지도 ${mappedCount.toLocaleString("ko-KR")}곳 보강`
    : `공단 주야간보호 시설현황 ${regionFacilities.length.toLocaleString("ko-KR")}곳`;
  $("#dataNoteText").textContent = detailed
    ? `시설현황 기준일 ${formatDate(NATIONAL_DIRECTORY.source.date)} · 평가 기준일 ${formatDate(NATIONAL_EVALUATIONS.source.date)} · 현재 운영·신규이용은 전화로 다시 확인하세요.`
    : `시설현황 기준일은 ${formatDate(NATIONAL_DIRECTORY.source.date)}이며 기관별 평가일은 카드에 따로 표시합니다. 평가 미공개를 낮은 품질로 보지 마세요.`;
  $("#qualityGuideSteps").innerHTML = detailed
    ? "<li><b>1</b> 공개근거 확인</li><li><b>2</b> 후보 3곳 저장</li><li><b>3</b> 현재 운영 전화 확인</li><li><b>4</b> 같은 질문으로 방문 비교</li>"
    : "<li><b>1</b> 공개근거 확인</li><li><b>2</b> 후보 3곳 저장</li><li><b>3</b> 현재 운영 전화 확인</li><li><b>4</b> 같은 질문으로 방문 비교</li>";

  /* SOFTM-region-quality-panel 시작: 선택 지역 전체의 공식 평가 분포와 원클릭 필터 표시 (2026-08-28) */
  $("#regionQualityCoverage").textContent = `${qualitySummary.evaluated.toLocaleString("ko-KR")}/${qualitySummary.total.toLocaleString("ko-KR")}곳 평가 공개`;
  $("#regionQualityLatest").textContent = qualitySummary.latestDate
    ? `가장 최근 평가일 ${formatDate(qualitySummary.latestDate)}`
    : "평가일 공개내역 없음";
  $$('[data-region-quality-count]').forEach((element) => {
    element.textContent = qualitySummary[element.dataset.regionQualityCount].toLocaleString("ko-KR");
  });
  /* SOFTM-region-quality-panel 끝: 지역 전체 숫자와 현재 검색결과 숫자를 혼동하지 않도록 분리 (2026-08-28) */

  $("#sortSelect").querySelector('option[value="distance"]').disabled = !detailed;
}
/* SOFTM-region-coverage 끝: 평가자료와 상세 운영자료를 혼동하지 않도록 제어 (2026-08-28) */

function renderFacilityList() {
  const list = $("#facilityList");
  if (!visibleFacilities.length) {
    list.innerHTML = `
      <div class="empty-state">
        <strong>조건에 맞는 기관이 없어요</strong>
        <p>${escapeHtml(state.province)} ${escapeHtml(state.district)}에서 선택한 필터를 줄이거나 기관명을 다시 검색해 보세요.</p>
        <button type="button" id="emptyReset">이 지역 필터 초기화</button>
      </div>`;
    $("#emptyReset")?.addEventListener("click", () => {
      state.filters.clear();
      state.query = "";
      state.mapBounds = null;
      $("#searchInput").value = "";
      syncFilterDialog();
      render({ fitMap: true });
    });
    return;
  }

  list.innerHTML = visibleFacilities.map((facility, index) => facilityCardTemplate(facility, index)).join("");
}

/* SOFTM-card-evidence-board 시작: 공단·가족조건·직접확인을 합산하지 않고 카드에서 나란히 표시 (2026-08-28) */
function decisionReadinessFor(facility) {
  return summarizeDecisionReadiness({
    evidenceViewed: state.evidenceViewedIds.has(facility.id),
    isSaved: state.compareIds.has(facility.id),
    selectedChecks: loadQualityChecklist(facility.id)
  });
}

function cardEvidenceBoardTemplate(facility) {
  const checked = loadQualityChecklist(facility.id);
  const familyEvidence = `필수조건 ${state.priorities.length}개 저장 · 제공 여부 전화 확인`;
  const currentEvidence = checked.has("operation")
    ? `현재 운영 확인 기록 · 전체 ${checked.size}/${QUALITY_CHECKS.length}`
    : `현재 운영 미확인 · 전체 ${checked.size}/${QUALITY_CHECKS.length}`;
  return `
    <div class="card-evidence-board">
      <div><span class="evidence-label evidence-label--official">공단 공개근거</span><strong>${facility.evaluation ? `${escapeHtml(facility.evaluation.grade)}등급 · ${formatDate(facility.evaluation.date)} 평가` : "평가 공개내역 미확인"}</strong></div>
      <div><span class="evidence-label evidence-label--family">가족 생활조건</span><strong>${familyEvidence}</strong></div>
      <div><span class="evidence-label evidence-label--direct">전화·방문 확인</span><strong>${currentEvidence}</strong></div>
    </div>`;
}
/* SOFTM-card-evidence-board 끝: 미확인 정보를 낮은 점수가 아닌 다음 확인 행동으로 전환 (2026-08-28) */

function facilityCardTemplate(facility) {
  const evaluation = facility.evaluation;
  const insight = evaluationInsight(evaluation);
  const isCompared = state.compareIds.has(facility.id);
  const readiness = decisionReadinessFor(facility);

  return `
    <article class="facility-card ${state.selectedId === facility.id ? "is-selected" : ""}" data-facility-id="${facility.id}">
      <button class="compare-toggle" type="button" data-compare="${facility.id}" aria-pressed="${isCompared}" aria-label="${escapeHtml(facility.name)} 후보 저장 ${isCompared ? "해제" : "추가"}">${isCompared ? "★" : "☆"}</button>
      <div class="facility-thumb" style="--thumb-a:${facility.colors[0]};--thumb-b:${facility.colors[1]}">
        <small>${facility.operator === "미연동" ? "운영주체 미연동" : `${facility.operator} 운영`}</small><strong>${escapeHtml(facility.name.slice(0, 2))}</strong>
      </div>
      <div class="card-main">
        <div class="card-topline">
          ${evaluation
            ? `<span class="evaluation-badge grade-${evaluation.grade}">공단평가 ${evaluation.grade} · ${evaluation.total}점</span>`
            : '<span class="evaluation-badge is-unrated">공단평가 공개내역 없음</span>'}
        </div>
        <h2>${escapeHtml(facility.name)}</h2>
        <p class="facility-address">${escapeHtml(compactAddress(facility.address))}</p>
        <p class="facility-meta"><span>${facility.coordinateAnomaly ? "공식 좌표 재확인 필요" : `기준점 ${formatDistance(facility.match.distance)}`}</span><span>운영주체 ${facility.operator}</span></p>
        ${cardEvidenceBoardTemplate(facility)}
        ${insight ? `<div class="evaluation-insight-row"><span class="quality-strength">강점 ${escapeHtml(insight.strongest.label)} ${formatEvaluationScore(insight.strongest.score)}</span><span class="quality-attention">방문확인 ${escapeHtml(insight.attention.label)} ${formatEvaluationScore(insight.attention.score)}</span></div>` : ""}
        <div class="tag-row"><span class="tag">시설현황 ${formatDate(facility.sourceDate)}</span>${facility.capacityPublished && Number.isFinite(facility.capacity) ? `<span class="tag">정원 ${facility.capacity.toLocaleString("ko-KR")}명 공개</span>` : '<span class="tag">정원 미공개</span>'}${facility.staffingPublished ? '<span class="tag">인력현황 공개</span>' : '<span class="tag">인력현황 미공개</span>'}</div>
        <div class="card-bottom">
          <p><span class="decision-readiness">결정 준비 ${readiness.completed}/${readiness.total}</span><small> 기관 품질점수가 아닙니다</small></p>
          <div class="card-actions"><button type="button" data-detail="${facility.id}">근거·확인 질문 보기</button><button class="candidate-action" type="button" data-compare="${facility.id}">${isCompared ? "후보에서 빼기" : "후보에 담기"}</button></div>
        </div>
      </div>
    </article>`;
}

function evaluationOnlyCardTemplate(facility, index) {
  const evaluation = facility.evaluation;
  const isCompared = state.compareIds.has(facility.id);
  const insight = evaluationInsight(evaluation);
  const readiness = decisionReadinessFor(facility);
  const detailStatus = facility.officialDetail ? "공단 기관상세 연동" : "주소·전화 상세 API 연동 전";
  return `
    <article class="facility-card facility-card--evaluation ${state.selectedId === facility.id ? "is-selected" : ""}" data-facility-id="${facility.id}">
      <button class="compare-toggle" type="button" data-compare="${facility.id}" aria-pressed="${isCompared}" aria-label="${escapeHtml(facility.name)} 후보 저장 ${isCompared ? "해제" : "추가"}">${isCompared ? "★" : "☆"}</button>
      <div class="facility-thumb evaluation-thumb grade-${evaluation.grade}" style="--thumb-a:${facility.colors[0]};--thumb-b:${facility.colors[1]}">
        <small>${escapeHtml(facility.operator)}</small><strong>${evaluation.grade}</strong><span>${evaluation.total}점</span>
      </div>
      <div class="card-main">
        <div class="card-topline"><span class="evaluation-badge grade-${evaluation.grade}">공단평가 ${evaluation.grade} · ${evaluation.total}점</span><span class="official-only-label">공식 평가 공개</span></div>
        <h2>${escapeHtml(facility.name)}</h2>
        <p class="facility-address">${escapeHtml(facility.address)}</p>
        <p class="facility-meta"><span>${escapeHtml(evaluation.cycle)}</span><span>${escapeHtml(facility.operator)}</span><span>기관코드 ${escapeHtml(facility.institutionCode)}</span>${facility.phone ? `<span>${escapeHtml(facility.phone)}</span>` : ""}</p>
        ${cardEvidenceBoardTemplate(facility)}
        <div class="evaluation-insight-row"><span class="quality-strength">강점 ${escapeHtml(insight.strongest.label)} ${formatEvaluationScore(insight.strongest.score)}</span><span class="quality-attention">방문확인 ${escapeHtml(insight.attention.label)} ${formatEvaluationScore(insight.attention.score)}</span></div>
        <div class="reason-row"><span class="reason-chip">평가일 ${formatDate(evaluation.date)}</span></div>
        <div class="tag-row"><span class="tag">${detailStatus}</span><span class="tag">공단자료 ${formatDate(facility.sourceDate)}</span></div>
        <div class="card-bottom">
          <p><span class="decision-readiness">결정 준비 ${readiness.completed}/${readiness.total}</span><small> 기관 품질점수가 아닙니다</small></p>
          <div class="card-actions"><button type="button" data-detail="${facility.id}">근거·확인 질문 보기</button><button class="candidate-action" type="button" data-compare="${facility.id}">${isCompared ? "후보에서 빼기" : "후보에 담기"}</button></div>
        </div>
      </div>
    </article>`;
}

function renderMap(fitMap = false) {
  const mapFacilities = visibleFacilities.filter((facility) => !facility.coordinateAnomaly && Number.isFinite(facility.lat) && Number.isFinite(facility.lng));
  careMap.update(mapFacilities, state.selectedId);
  if (fitMap && mapFacilities.length) careMap.fit(mapFacilities);
  $("#mapDataUnavailable").hidden = mapFacilities.length > 0 || visibleFacilities.length === 0;

  const top = visibleFacilities[0];
  $("#mapTopScore").textContent = top?.evaluation?.grade ?? "-";
  $("#mapTopScoreLabel").textContent = top?.evaluation ? "공단평가" : "평가 미확인";
  $("#mapTopName").textContent = top?.name ?? "조건에 맞는 센터가 없어요";
  $("#mapTopHeading").textContent = "현재 표시 순서의 첫 후보";
  $("#mapTopReason").textContent = top
    ? `${top.evaluation ? `공단 ${top.evaluation.total}점 · ` : "공개평가 미확인 · "}현재 운영·송영은 전화 확인 전`
    : "필터를 줄이거나 지역을 다시 선택해 주세요";
  $("#mapTopDetail").disabled = !top;
  $("#mapTopDetail").dataset.facilityId = top?.id || "";
}

function renderFilterState() {
  $$("[data-filter]").forEach((button) => {
    button.setAttribute("aria-pressed", String(state.filters.has(button.dataset.filter)));
  });
  const filterCount = $("#filterCount");
  filterCount.textContent = state.filters.size;
  filterCount.hidden = state.filters.size === 0;
  syncFilterDialog();
}

function renderCompareBar() {
  const bar = $("#compareBar");
  const selected = [...state.compareIds].map((id) => FACILITY_BY_ID.get(id)).filter(Boolean);
  bar.hidden = selected.length === 0;
  $("#compareCount").textContent = selected.length;
  $("#compareItems").innerHTML = selected.map((facility) => `
    <div class="compare-mini"><span>${escapeHtml(facility.name)}</span><button type="button" data-remove-compare="${facility.id}" aria-label="${escapeHtml(facility.name)} 저장 후보에서 제거">×</button></div>`).join("");
  $("#compareOpen").disabled = selected.length < 2;
}

function bindDialogControls() {
  $$('[data-open-dialog]').forEach((button) => {
    button.addEventListener("click", () => {
      const dialog = document.getElementById(button.dataset.openDialog);
      if (!dialog) return;
      if (dialog.id === "filterDialog") syncFilterDialog();
      if (dialog.id === "careFitDialog") syncPrioritiesDialog();
      if (dialog.id === "costDialog") updateCostCalculator();
      if (dialog.id === "regionDialog") {
        state.pendingProvince = state.province;
        state.pendingDistrict = state.district;
        populateRegionPicker();
      }
      dialog.showModal();
    });
  });

  $$('[data-close-dialog]').forEach((button) => {
    button.addEventListener("click", () => document.getElementById(button.dataset.closeDialog)?.close());
  });

  $$('dialog').forEach((dialog) => {
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) dialog.close();
    });
  });
}

function populateRegionPicker() {
  $("#provinceGrid").innerHTML = PROVINCES.map((province) => `
    <button type="button" data-province="${province}" class="${state.pendingProvince === province ? "is-selected" : ""}">${province}</button>`).join("");
  renderDistrictGrid();

  $("#provinceGrid").onclick = (event) => {
    const button = event.target.closest("[data-province]");
    if (!button) return;
    const provinceChanged = state.pendingProvince !== button.dataset.province;
    state.pendingProvince = button.dataset.province;
    if (provinceChanged) state.pendingDistrict = "전체";
    populateRegionPicker();
  };
}

function renderDistrictGrid() {
  const officialDistricts = NATIONAL_DIRECTORY.regions[state.pendingProvince] || [];
  const fallbackDistricts = state.pendingProvince === "서울특별시" ? SEOUL_DISTRICTS : [];
  const districts = ["전체", ...(officialDistricts.length ? officialDistricts : fallbackDistricts).filter(Boolean)];
  $("#districtGrid").innerHTML = districts.map((district) => `
    <button type="button" data-district="${district}" class="${state.pendingDistrict === district ? "is-selected" : ""}">${district}</button>`).join("");
  $("#provinceBreadcrumb").textContent = state.pendingProvince;
  $("#districtBreadcrumb").textContent = state.pendingDistrict;
  $("#districtGrid").onclick = (event) => {
    const button = event.target.closest("[data-district]");
    if (!button) return;
    state.pendingDistrict = button.dataset.district;
    renderDistrictGrid();
  };
}

$("#applyRegion").addEventListener("click", () => {
  state.province = state.pendingProvince;
  state.district = state.pendingDistrict;
  saveRegionSelection();
  state.mapBounds = null;
  if (!hasDetailedRegion()) {
    if (state.sort === "distance") state.sort = "quality";
    $("#sortSelect").value = state.sort;
  }
  render({ fitMap: true });
  const count = getRegionFacilities().length;
  showToast(hasDetailedRegion()
    ? `${state.province} ${state.district}는 일부 기관의 전화·지도를 보강했어요.`
    : `${state.province} ${state.district} 공단 시설현황 ${count.toLocaleString("ko-KR")}곳을 불러왔어요.`);
});

function bindSearchAndSort() {
  $("#searchInput").addEventListener("input", (event) => {
    state.query = event.target.value;
    state.mapBounds = null;
    render();
  });
  $("#sortSelect").addEventListener("change", (event) => {
    if (!hasDetailedRegion() && event.target.value === "distance") {
      event.target.value = "quality";
      showToast("이 지역은 주소 좌표화 후 거리순을 제공해요.");
      return;
    }
    state.sort = event.target.value;
    render();
  });
}

function bindFilters() {
  $$("[data-filter]").forEach((button) => {
    button.addEventListener("click", () => {
      const filter = button.dataset.filter;
      if (state.filters.has(filter)) state.filters.delete(filter);
      else state.filters.add(filter);
      state.mapBounds = null;
      render();
    });
  });

  $("#filterDialog").addEventListener("change", () => {
    const draftFilters = new Set($$('input[name="filters"]:checked', $("#filterDialog")).map((input) => input.value));
    const count = getRegionFacilities().filter((facility) => matchesFilters(facility, draftFilters, state.query)).length;
    $("#filterResultPreview").textContent = `${count}곳`;
  });

  $("#applyFilters").addEventListener("click", () => {
    state.filters = new Set($$('input[name="filters"]:checked', $("#filterDialog")).map((input) => input.value));
    state.mapBounds = null;
    render();
  });

  $("#resetFilters").addEventListener("click", () => {
    state.filters.clear();
    syncFilterDialog();
    $("#filterResultPreview").textContent = `${getRegionFacilities().length}곳`;
  });
}

function syncFilterDialog() {
  $$('input[name="filters"]', $("#filterDialog")).forEach((input) => {
    input.checked = state.filters.has(input.value);
  });
}

function bindCareFit() {
  $("#applyCareFit").addEventListener("click", (event) => {
    const priorities = $$('input[name="priority"]:checked', $("#careFitDialog")).map((input) => input.value);
    if (!priorities.length) {
      event.preventDefault();
      showToast("가장 중요한 조건을 하나 이상 골라주세요.");
      return;
    }
    state.priorities = priorities;
    localStorage.setItem("care-fit-priorities", JSON.stringify(priorities));
    localStorage.setItem("care-fit-concern", $("#familyConcern").value.trim());
    state.sort = "quality";
    $("#sortSelect").value = state.sort;
    render();
    $("#listPane").scrollTo({ top: 0, behavior: "smooth" });
    showToast(`${summarizePriorities(priorities)} 조건을 같은 전화·방문 질문에 적용했어요.`);
  });

  $("#resetPriorities").addEventListener("click", () => {
    state.priorities = ["distance", "transport"];
    syncPrioritiesDialog();
  });
}

function syncPrioritiesDialog() {
  $$('input[name="priority"]', $("#careFitDialog")).forEach((input) => {
    input.checked = state.priorities.includes(input.value);
  });
  $("#familyConcern").value = localStorage.getItem("care-fit-concern") || "";
}

function bindCalculator() {
  ["costGrade", "costDuration", "costDays", "costCopay", "costMeal"].forEach((id) => {
    const updateFromControl = () => {
      updateCostCalculator();
    };
    $(`#${id}`).addEventListener("input", updateFromControl);
    $(`#${id}`).addEventListener("change", updateFromControl);
  });

  $("#shareCost").addEventListener("click", async () => {
    const result = currentCostResult();
    const text = `[돌봄잇다 예상비용]\n주야간보호센터 일반 계산\n${result.gradeLabel} · ${result.durationLabel} · 월 ${result.days}일\n예상 본인부담 ${formatWon(result.total)} (급여 ${formatWon(result.copay)} + 비급여 ${formatWon(result.nonBenefit)}${result.excess ? ` + 한도초과 ${formatWon(result.excess)}` : ""})\n※ 2026년 수가 기준 단순 예상치이며 센터별 비급여를 다시 확인하세요.`;
    await copyText(text, "비용 계산 결과를 복사했어요.");
  });
}

function currentCostResult() {
  return calculateMonthlyCost({
    grade: $("#costGrade").value,
    duration: $("#costDuration").value,
    days: $("#costDays").value,
    copayRate: $("#costCopay").value,
    dailyNonBenefit: $("#costMeal").value
  });
}

function updateCostCalculator() {
  const result = currentCostResult();
  $("#costDaysValue").textContent = `${result.days}일`;
  $("#costTotal").textContent = formatWon(result.total);
  $("#costSummary").textContent = `${result.gradeLabel} · ${result.durationLabel} · 월 ${result.days}일`;
  $("#costBenefit").textContent = formatWon(result.benefitTotal);
  $("#costCopayAmount").textContent = formatWon(result.copay);
  $("#costNonBenefit").textContent = formatWon(result.nonBenefit);
  $("#costLimit").textContent = formatWon(result.monthlyLimit);
  $("#costLimitBar").style.width = `${Math.max(3, result.limitRatio * 100)}%`;
  $("#costLimitBar").style.background = result.overLimit ? "#ff9a79" : "#7bd5ae";
  $("#costLimitMessage").textContent = result.overLimit
    ? `월 한도를 ${formatWon(result.excess)} 초과해 초과분은 전액 부담으로 계산했어요.`
    : `월 한도까지 ${formatWon(result.monthlyLimit - result.benefitTotal)} 남는 예상입니다.`;
}

function bindFacilityList() {
  $("#facilityList").addEventListener("click", (event) => {
    const compareButton = event.target.closest("[data-compare]");
    if (compareButton) {
      toggleCompare(compareButton.dataset.compare);
      return;
    }
    const detailButton = event.target.closest("[data-detail]");
    if (detailButton) {
      openDetail(detailButton.dataset.detail);
      return;
    }
    const inquiryButton = event.target.closest("[data-inquiry]");
    if (inquiryButton) {
      openDetail(inquiryButton.dataset.inquiry, true);
      return;
    }
    const card = event.target.closest("[data-facility-id]");
    if (card) selectFacility(card.dataset.facilityId);
  });
}

function selectFacility(id) {
  state.selectedId = id;
  renderFacilityList();
  careMap.update(visibleFacilities.filter((facility) => !facility.coordinateAnomaly && Number.isFinite(facility.lat) && Number.isFinite(facility.lng)), state.selectedId);
  const facility = visibleFacilities.find((item) => item.id === id);
  if (facility && !facility.coordinateAnomaly && Number.isFinite(facility.lat) && Number.isFinite(facility.lng)) careMap.focus(facility);
  else showToast("공단 주소는 연결됐고 지도 위치는 주소 좌표화 후 제공해요.");
  const card = $(`[data-facility-id="${id}"]`);
  card?.scrollIntoView({ behavior: "smooth", block: "nearest" });
}

function openDetail(id, focusInquiry = false) {
  const base = FACILITY_BY_ID.get(id);
  if (!base) return;
  markEvidenceViewed(id);
  renderFacilityList();
  const facility = rankFacilities([base], state.priorities)[0];
  const cost = calculateMonthlyCost({ grade: "3", duration: "8-10", days: 20, copayRate: 0.15, dailyNonBenefit: 5000 });
  const checkedQuality = loadQualityChecklist(facility.id);
  const evaluation = facility.evaluation;
  const staffing = facility.staffing || {};
  const dialog = $("#detailDialog");
  $("#detailContent").innerHTML = `
    <header class="detail-hero">
      <div>
        <span class="sheet__eyebrow">공단 공개근거 · 가족 생활조건 · 직접 확인</span>
        <h2 id="detailDialogTitle">${escapeHtml(facility.name)}</h2>
        <p>${escapeHtml(facility.address)} · 기관코드 ${escapeHtml(facility.institutionCode)}</p>
        <div class="detail-score-row">${evaluation ? `<span>공단 주야간보호 ${evaluation.grade}등급 · ${evaluation.total}점</span>` : "<span>공단 주야간보호 평가 공개내역 미확인</span>"}<span>가족 필수조건 ${state.priorities.length}개 기록 · 제공 여부 전화 확인 전</span></div>
      </div>
      <button class="icon-close" type="button" data-detail-close aria-label="닫기">×</button>
    </header>
    <div class="detail-grid">
      <div>
        <section class="detail-section evaluation-section">
          <div class="section-heading"><h3>공단 주야간보호 평가</h3><a href="https://www.data.go.kr/data/15104801/fileData.do" target="_blank" rel="noreferrer">공식 원문</a></div>
          ${evaluation ? `
            <div class="evaluation-summary">
              <div class="evaluation-grade grade-${evaluation.grade}"><strong>${evaluation.grade}</strong><small>평가등급</small></div>
              <div><strong>${evaluation.total}점</strong><span>${formatDate(evaluation.date)} 평가 · ${evaluation.careType}</span><small>공단 평가는 중요한 출발점이며 현재 운영상태와 동일하다고 단정할 수 없습니다.</small></div>
            </div>
            <div class="evaluation-areas">
              ${evaluationAreaTemplate("기관운영", evaluation.operation)}
              ${evaluationAreaTemplate("환경·안전", evaluation.safety)}
              ${evaluationAreaTemplate("권리보장", evaluation.rights)}
              ${evaluationAreaTemplate("급여과정", evaluation.process)}
              ${evaluationAreaTemplate("급여결과", evaluation.results)}
            </div>
            ${evaluationGuidanceTemplate(evaluation)}` : `
            <div class="evaluation-empty"><strong>일치하는 주야간보호 평가 내역을 찾지 못했어요.</strong><p>미평가·신규·명칭 변경 등 여러 이유가 있을 수 있으므로 낮은 품질로 해석하지 말고 센터와 공단에 확인하세요.</p></div>`}
        </section>
        <section class="detail-section">
          <div class="section-heading"><h3>공단 시설현황 공개값</h3><a href="https://www.data.go.kr/data/15124763/fileData.do" target="_blank" rel="noreferrer">공식 원문</a></div>
          <div class="detail-facts">
            <div><small>지정일</small><strong>${facility.designatedDate ? formatDate(facility.designatedDate) : "미공개"}</strong></div>
            <div><small>자료 기준일</small><strong>${formatDate(facility.sourceDate)}</strong></div>
            <div><small>정원</small><strong>${facility.capacityPublished && Number.isFinite(facility.capacity) ? `${facility.capacity.toLocaleString("ko-KR")}명` : "미공개"}</strong></div>
            <div><small>운영주체</small><strong>${escapeHtml(facility.operator)}</strong></div>
            <div><small>요양보호사 공개값</small><strong>${facility.staffingPublished && Number.isFinite(staffing.careWorker) ? `${staffing.careWorker.toLocaleString("ko-KR")}명` : "미공개"}</strong></div>
            <div><small>사회복지사 공개값</small><strong>${facility.staffingPublished && Number.isFinite(staffing.socialWorker) ? `${staffing.socialWorker.toLocaleString("ko-KR")}명` : "미공개"}</strong></div>
            <div><small>간호사·간호조무사 공개값</small><strong>${facility.staffingPublished && (Number.isFinite(staffing.nurse) || Number.isFinite(staffing.nursingAssistant)) ? `${(staffing.nurse || 0) + (staffing.nursingAssistant || 0)}명` : "미공개"}</strong></div>
            <div><small>전화·지도</small><strong>${facility.phone ? "지역 공개자료 보강" : "상세 API·좌표화 전"}</strong></div>
          </div>
          <p class="quality-disclaimer">정원과 인력은 공개 기준일의 원문값입니다. 현재 현원, 상시 근무인원, 실제 이용시간대 배치 또는 충분한 인력을 뜻하지 않으므로 전화·방문 때 다시 확인하세요.</p>
        </section>
        ${qualityDecisionTemplate(facility, checkedQuality, "공단 등급 하나로 결정하지 않고, 실제 이용시간대에 직접 확인한 내용까지 가족과 함께 비교하세요.")}
      </div>
      <aside class="inquiry-panel" id="inquiryPanel">
        <h3>오늘 같은 질문으로 전화하세요</h3>
        <p>선택한 생활조건: ${escapeHtml(summarizePriorities(state.priorities) || "아직 없음")}</p>
        <ol class="call-question-list"><li>현재 주야간보호를 운영하고 신규 이용이 가능한가요?</li><li>우리 집까지 송영 가능하며 편도 탑승시간은 얼마인가요?</li><li>실제 이용시간대 담당 인력과 결원 대체 방식은 무엇인가요?</li><li>낙상·건강 변화 때 대응 순서와 가족 통지 기준은 무엇인가요?</li><li>거부·불안 때 선택권과 대체활동을 어떻게 보장하나요?</li><li>기본비용·비급여·체험·해지 조건을 서면으로 받을 수 있나요?</li></ol>
        ${facility.phone ? `<a href="${phoneHref(facility.phone)}">센터에 전화 ${escapeHtml(facility.phone)}</a>` : '<a href="https://www.longtermcare.or.kr/npbs/r/a/201/selectLtcoSrch.web?menuId=npe0000000650" target="_blank" rel="noreferrer">공단 기관찾기에서 현재 전화 확인</a>'}
        <button type="button" data-detail-cost="${facility.id}">일반 예상비용 계산 ${formatWon(cost.total)}</button>
      </aside>
    </div>`;

  $("[data-detail-close]", dialog).addEventListener("click", () => dialog.close());
  bindQualityDecisionTools(dialog, facility);
  $("[data-detail-cost]", dialog).addEventListener("click", () => {
    $("#costMeal").value = 5000;
    updateCostCalculator();
    dialog.close();
    $("#costDialog").showModal();
  });

  dialog.showModal();
  if (focusInquiry) requestAnimationFrame(() => $("#inquiryPanel")?.scrollIntoView({ behavior: "smooth", block: "center" }));
}

/* SOFTM-evaluation-detail 시작: 전국 기관은 공단 평가근거와 방문확인만 제공하고 미연동 상세정보는 만들지 않음 (2026-08-28) */
function openEvaluationOnlyDetail(facility) {
  const evaluation = facility.evaluation;
  const checkedQuality = loadQualityChecklist(facility.id);
  const dialog = $("#detailDialog");
  $("#detailContent").innerHTML = `
    <header class="detail-hero">
      <div>
        <span class="sheet__eyebrow">국민건강보험공단 주야간보호 평가</span>
        <h2 id="detailDialogTitle">${escapeHtml(facility.name)}</h2>
        <p>${escapeHtml(facility.address)} · 기관코드 ${escapeHtml(facility.institutionCode)}</p>
        <div class="detail-score-row"><span>공단 ${evaluation.grade}등급 · ${evaluation.total}점</span><span>${escapeHtml(evaluation.cycle)}</span></div>
      </div>
      <button class="icon-close" type="button" data-detail-close aria-label="닫기">×</button>
    </header>
    <div class="detail-grid detail-grid--official-only">
      <div>
        <section class="detail-section evaluation-section">
          <div class="section-heading"><h3>공식 평가영역</h3><a href="https://www.data.go.kr/data/15104801/fileData.do" target="_blank" rel="noreferrer">공식 원문</a></div>
          <div class="evaluation-summary">
            <div class="evaluation-grade grade-${evaluation.grade}"><strong>${evaluation.grade}</strong><small>평가등급</small></div>
            <div><strong>${evaluation.total}점</strong><span>${formatDate(evaluation.date)} 평가 · ${escapeHtml(evaluation.careType)}</span><small>평가 당시 결과이며 현재 운영상태는 방문·전화로 다시 확인해야 합니다.</small></div>
          </div>
          <div class="evaluation-areas">
            ${evaluationAreaTemplate("기관운영", evaluation.operation)}
            ${evaluationAreaTemplate("환경·안전", evaluation.safety)}
            ${evaluationAreaTemplate("권리보장", evaluation.rights)}
            ${evaluationAreaTemplate("급여과정", evaluation.process)}
            ${evaluationAreaTemplate("급여결과", evaluation.results)}
            ${evaluationAreaTemplate("수급자 존중", evaluation.respect)}
            ${evaluationAreaTemplate("급여제공", evaluation.service)}
          </div>
          ${evaluationGuidanceTemplate(evaluation)}
        </section>
        ${qualityDecisionTemplate(facility, checkedQuality, "평가등급은 후보를 고르는 출발점입니다. 실제 이용시간대의 인력·안전·돌봄 모습을 직접 확인하세요.")}
      </div>
      <aside class="official-data-panel">
        <span>현재 제공 범위</span><h3>공단 평가 공개자료</h3>
        <dl><div><dt>운영주체</dt><dd>${escapeHtml(facility.operator)}</dd></div><div><dt>자료 기준일</dt><dd>${formatDate(facility.sourceDate)}</dd></div>${facility.phone ? `<div><dt>공식 전화</dt><dd>${escapeHtml(facility.phone)}</dd></div>` : ""}${facility.officialDetail?.designatedDate ? `<div><dt>기관 지정일</dt><dd>${formatCompactDate(facility.officialDetail.designatedDate)}</dd></div>` : ""}</dl>
        <p>${facility.officialDetail ? "공단 기관상세 일반현황을 연결했습니다. 지도 좌표와 운영시간·송영정보는 별도 확인이 필요합니다." : "주소·전화는 공단 기관상세 API 서비스키 연결 후, 지도는 주소 정규화·좌표 변환 후 표시합니다."}</p>
        ${facility.phone ? `<a href="${phoneHref(facility.phone)}">센터에 전화 ${escapeHtml(facility.phone)}</a>` : `<a href="https://www.longtermcare.or.kr/npbs/r/a/201/selectLtcoSrch.web?menuId=npe0000000650" target="_blank" rel="noreferrer">공단 장기요양기관 찾기에서 확인</a>`}
      </aside>
    </div>`;

  $("[data-detail-close]", dialog).addEventListener("click", () => dialog.close());
  bindQualityDecisionTools(dialog, facility);
  dialog.showModal();
}
/* SOFTM-evaluation-detail 끝: 미확인 주소·전화·운영정보를 평가자료에 섞지 않음 (2026-08-28) */

function evaluationAreaTemplate(label, score) {
  if (!Number.isFinite(score)) return "";
  return `<div><span>${escapeHtml(label)}</span><strong>${Number(score).toFixed(1)}</strong><i><b style="width:${Math.max(0, Math.min(100, score))}%"></b></i></div>`;
}

function evaluationGuidanceTemplate(evaluation) {
  const insight = evaluationInsight(evaluation);
  if (!insight) return "";
  return `
    <div class="evaluation-guidance">
      <div class="is-strength"><span>공개평가 강점</span><strong>${escapeHtml(insight.strongest.label)} ${formatEvaluationScore(insight.strongest.score)}</strong></div>
      <div class="is-attention"><span>방문 때 먼저 확인</span><strong>${escapeHtml(insight.attention.label)} ${formatEvaluationScore(insight.attention.score)}</strong><small>${escapeHtml(insight.attention.question)}</small></div>
    </div>`;
}

/* SOFTM-visit-note 시작: 전화·방문에서 확인한 판단 근거를 기관별로 현재 기기에 저장 (2026-08-28) */
function qualityDecisionTemplate(facility, checkedQuality, disclaimer) {
  const note = loadQualityNote(facility.id);
  const institutionCode = facility.institutionCode || facility.evaluation?.institutionCode || "";
  const readiness = decisionReadinessFor(facility);
  return `
    <section class="detail-section quality-decision">
      <div class="section-heading"><h3>결정 준비 확인표</h3><strong id="qualityProgressText">${readiness.completed}/${readiness.total} 단계</strong></div>
      <p class="decision-score-note">기관 품질점수가 아니라 가족이 근거를 확인한 진행상태입니다.</p>
      <div class="quality-progress"><span id="qualityProgressBar" style="width:${readiness.completed / readiness.total * 100}%"></span></div>
      <div class="decision-steps">${readiness.steps.map((step) => `<span data-decision-step="${step.id}" class="${step.complete ? "is-complete" : ""}">${step.complete ? "✓" : "○"} ${escapeHtml(step.label)}</span>`).join("")}</div>
      <div class="quality-checklist">${QUALITY_CHECKS.map((item) => `
        <label><input type="checkbox" data-quality-check="${item.id}" ${checkedQuality.has(item.id) ? "checked" : ""}><span><strong>${escapeHtml(item.title)}</strong><small>${escapeHtml(item.question)}</small></span></label>`).join("")}</div>
      <p class="quality-disclaimer">${escapeHtml(disclaimer)}</p>
      <div class="official-check-tools"><a href="https://www.longtermcare.or.kr/npbs/r/a/201/selectLtcoSrch.web?menuId=npe0000000650" target="_blank" rel="noreferrer">공단에서 현재 운영 확인</a><button type="button" data-copy-official-identity>기관명${institutionCode ? "·코드" : ""} 복사</button></div>
      <label class="quality-note"><strong>전화·방문 메모</strong><textarea data-quality-note rows="4" maxlength="1000" placeholder="예: 화요일 14시 방문, 어르신 표정이 편안했고 식사 도움 인력을 다시 확인하기">${escapeHtml(note.text)}</textarea><small><span data-quality-note-status>${note.updatedAt ? `${formatSavedTime(note.updatedAt)} 저장` : "아직 저장된 메모가 없습니다."}</span> 현재 기기에만 저장됩니다. 이름·질병 등 민감정보는 적지 마세요.</small></label>
      <div class="quality-actions"><button class="copy-checklist" type="button" data-copy-checklist>가족에게 공유</button><button class="print-checklist" type="button" data-print-checklist>방문용 인쇄</button></div>
    </section>`;
}

function bindQualityDecisionTools(dialog, facility) {
  $$('[data-quality-check]', dialog).forEach((input) => {
    input.addEventListener("change", () => {
      const selectedChecks = new Set($$('[data-quality-check]:checked', dialog).map((item) => item.dataset.qualityCheck));
      saveQualityChecklist(facility.id, selectedChecks);
      updateQualityProgress(dialog, facility);
      renderFacilityList();
    });
  });
  const noteInput = $("[data-quality-note]", dialog);
  const noteStatus = $("[data-quality-note-status]", dialog);
  noteInput.addEventListener("input", () => {
    const saved = saveQualityNote(facility.id, noteInput.value);
    noteStatus.textContent = saved ? "방금 저장됨" : "이 브라우저에서는 저장할 수 없음";
  });
  $("[data-copy-official-identity]", dialog).addEventListener("click", () => copyOfficialIdentity(facility));
  $("[data-copy-checklist]", dialog).addEventListener("click", () => copyQualityChecklist(facility));
  $("[data-print-checklist]", dialog).addEventListener("click", () => printQualityChecklist(facility));
}

async function copyOfficialIdentity(facility) {
  const institutionCode = facility.institutionCode || facility.evaluation?.institutionCode || "";
  const text = [`기관명: ${facility.name}`, institutionCode ? `기관코드: ${institutionCode}` : ""].filter(Boolean).join("\n");
  await copyText(text, institutionCode ? "공단 조회용 기관명과 코드를 복사했어요." : "공단 조회용 기관명을 복사했어요.");
}

function loadQualityNote(facilityId) {
  try {
    const saved = JSON.parse(localStorage.getItem("care-quality-notes") || "{}");
    const note = saved[facilityId];
    if (typeof note === "string") return { text: note, updatedAt: "" };
    return note && typeof note.text === "string" ? note : { text: "", updatedAt: "" };
  } catch {
    return { text: "", updatedAt: "" };
  }
}

function saveQualityNote(facilityId, text) {
  try {
    const saved = JSON.parse(localStorage.getItem("care-quality-notes") || "{}");
    if (text.trim()) saved[facilityId] = { text, updatedAt: new Date().toISOString() };
    else delete saved[facilityId];
    localStorage.setItem("care-quality-notes", JSON.stringify(saved));
    return true;
  } catch {
    return false;
  }
}

function formatSavedTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "이전에";
  return new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(date);
}

function summarizeQualityNote(facilityId, maxLength = 60) {
  const text = loadQualityNote(facilityId).text.trim().replace(/\s+/g, " ");
  return text.length > maxLength ? `${text.slice(0, maxLength)}…` : text;
}
/* SOFTM-visit-note 끝: 공단 평가와 가족의 현장 관찰을 분리해 함께 비교 (2026-08-28) */

function loadQualityChecklist(facilityId) {
  try {
    const saved = JSON.parse(localStorage.getItem("care-quality-checklists") || "{}");
    return new Set(Array.isArray(saved[facilityId]) ? saved[facilityId] : []);
  } catch {
    return new Set();
  }
}

function saveQualityChecklist(facilityId, selectedChecks) {
  try {
    const saved = JSON.parse(localStorage.getItem("care-quality-checklists") || "{}");
    saved[facilityId] = [...selectedChecks];
    localStorage.setItem("care-quality-checklists", JSON.stringify(saved));
  } catch {
    showToast("이 브라우저에서는 방문 확인 내용을 저장할 수 없어요.");
  }
}

function updateQualityProgress(dialog, facility) {
  const readiness = decisionReadinessFor(facility);
  $("#qualityProgressText", dialog).textContent = `${readiness.completed}/${readiness.total} 단계`;
  $("#qualityProgressBar", dialog).style.width = `${readiness.completed / readiness.total * 100}%`;
  readiness.steps.forEach((step) => {
    const element = $(`[data-decision-step="${step.id}"]`, dialog);
    if (!element) return;
    element.classList.toggle("is-complete", step.complete);
    element.textContent = `${step.complete ? "✓" : "○"} ${step.label}`;
  });
}

async function copyQualityChecklist(facility) {
  const selected = loadQualityChecklist(facility.id);
  const insight = evaluationInsight(facility.evaluation);
  const evaluationLine = facility.evaluation
    ? `공단 주야간보호 평가: ${facility.evaluation.grade}등급 · ${facility.evaluation.total}점 (${facility.evaluation.date})`
    : "공단 주야간보호 평가: 공개 내역 없음 · 별도 확인 필요";
  const checklistLines = QUALITY_CHECKS.map((item) => `${selected.has(item.id) ? "[확인]" : "[미확인]"} ${item.title} — ${item.question}`);
  const fitLine = `가족 필수조건: ${summarizePriorities(state.priorities) || "아직 설정하지 않음"} · 실제 제공 여부 전화 확인 필요`;
  const attentionLine = insight ? `방문 우선질문: ${insight.attention.label} ${formatEvaluationScore(insight.attention.score)} — ${insight.attention.question}` : "";
  const note = loadQualityNote(facility.id).text.trim();
  const text = `[돌봄잇다 센터 결정 준비표]\n${facility.name}\n${evaluationLine}\n${fitLine}${attentionLine ? `\n${attentionLine}` : ""}\n\n${checklistLines.join("\n")}${note ? `\n\n[전화·방문 메모]\n${note}` : ""}\n\n※ 공단 평가·가족 생활조건·직접 확인을 서로 다른 근거로 보고 결정하세요.`;
  await copyText(text, "센터 결정 준비표를 복사했어요.");
}

/* SOFTM-print-checklist 시작: 평가시점·우선질문·현장기록을 한 장의 방문 준비표로 인쇄 (2026-08-28) */
function printQualityChecklist(facility) {
  const evaluation = facility.evaluation;
  const insight = evaluationInsight(evaluation);
  const checked = loadQualityChecklist(facility.id);
  const note = loadQualityNote(facility.id).text.trim();
  $("#printArea").innerHTML = `
    <article class="print-sheet">
      <header><span>돌봄잇다 · 센터 방문 준비표</span><h1>${escapeHtml(facility.name)}</h1><p>${escapeHtml(facility.address || `${facility.province} ${facility.district}`)}</p></header>
      <section><h2>공단 공개평가</h2><p>${evaluation ? `${escapeHtml(evaluation.grade)}등급 · ${formatEvaluationScore(evaluation.total)} · ${formatDate(evaluation.date)} 평가` : "공개 내역 없음 · 별도 확인 필요"}</p>${insight ? `<p><strong>방문 우선질문:</strong> ${escapeHtml(insight.attention.label)} ${formatEvaluationScore(insight.attention.score)} — ${escapeHtml(insight.attention.question)}</p>` : ""}<small>평가 당시 결과이며 현재 운영상태는 전화·방문으로 다시 확인해야 합니다.</small></section>
      <section><h2>방문 확인 ${checked.size}/${QUALITY_CHECKS.length}</h2><ul>${QUALITY_CHECKS.map((item) => `<li class="${checked.has(item.id) ? "is-checked" : ""}"><b>${checked.has(item.id) ? "✓" : "□"} ${escapeHtml(item.title)}</b><span>${escapeHtml(item.question)}</span></li>`).join("")}</ul></section>
      <section><h2>전화·방문 메모</h2><div class="print-note">${note ? escapeHtml(note).replaceAll("\n", "<br>") : "메모할 내용을 적어주세요."}</div></section>
      <footer>출력일 ${new Intl.DateTimeFormat("ko-KR", { dateStyle: "long" }).format(new Date())} · 개인정보·민감정보 기록에 주의하세요.</footer>
    </article>`;
  window.print();
}
/* SOFTM-print-checklist 끝: 온라인 후보 비교를 오프라인 방문 판단으로 연결 (2026-08-28) */

function bindComparison() {
  $("#compareBar").addEventListener("click", (event) => {
    const remove = event.target.closest("[data-remove-compare]");
    if (remove) toggleCompare(remove.dataset.removeCompare);
  });
  $("#compareReset").addEventListener("click", () => {
    state.compareIds.clear();
    saveComparedFacilities();
    renderFacilityList();
    renderCompareBar();
  });
  $("#compareOpen").addEventListener("click", openCompareDialog);
  $("#shareCompare").addEventListener("click", shareComparison);
}

function toggleCompare(id) {
  const wasSaved = state.compareIds.has(id);
  if (wasSaved) state.compareIds.delete(id);
  else if (state.compareIds.size >= 3) {
    showToast("비교 후보는 최대 3곳까지 저장할 수 있어요.");
    return;
  } else state.compareIds.add(id);
  const persisted = saveComparedFacilities();
  renderFacilityList();
  renderCompareBar();
  showToast(persisted
    ? (wasSaved ? "저장 후보에서 뺐어요." : "비교 후보로 저장했어요.")
    : "현재 화면의 비교 후보로만 추가했어요.");
}

function openCompareDialog() {
  const selected = [...state.compareIds].map((id) => FACILITY_BY_ID.get(id)).filter(Boolean);
  if (selected.length < 2) {
    showToast("비교할 센터를 2곳 이상 골라주세요.");
    return;
  }
  const ranked = rankFacilities(selected, state.priorities, state.sort);
  const rows = [
    ["공단 공개근거 · 평가", ...ranked.map((facility) => facility.evaluation ? `${facility.evaluation.grade}등급 · ${facility.evaluation.total}점 · ${formatDate(facility.evaluation.date)}` : "공개내역 미확인")],
    ["공단 공개근거 · 환경·안전", ...ranked.map((facility) => Number.isFinite(facility.evaluation?.safety) ? `${formatEvaluationScore(facility.evaluation.safety)}` : "공개내역 미확인")],
    ["공단 공개근거 · 권리보장", ...ranked.map((facility) => Number.isFinite(facility.evaluation?.rights) ? `${formatEvaluationScore(facility.evaluation.rights)}` : "공개내역 미확인")],
    ["공단 공개근거 · 방문 질문", ...ranked.map((facility) => {
      const insight = evaluationInsight(facility.evaluation);
      return insight ? `${insight.attention.label} ${formatEvaluationScore(insight.attention.score)}` : "평가영역 확인 필요";
    })],
    ["가족 생활조건 · 질문", ...ranked.map(() => `${summarizePriorities(state.priorities) || "미설정"} · 제공 여부 전화 확인`)],
    ["직접 확인 · 현재 운영", ...ranked.map((facility) => loadQualityChecklist(facility.id).has("operation") ? "확인 기록 있음" : "미확인 · 전화 필요")],
    ["직접 확인 · 전화·방문", ...ranked.map((facility) => `${loadQualityChecklist(facility.id).size}/${QUALITY_CHECKS.length}개 기록`)],
    ["결정 준비", ...ranked.map((facility) => {
      const progress = decisionReadinessFor(facility);
      return `${progress.completed}/${progress.total}단계 · 품질점수 아님`;
    })],
    ["다음 행동", ...ranked.map((facility) => decisionReadinessFor(facility).next?.label || "가족과 최종 의견 맞추기")],
    ["전화·방문 메모", ...ranked.map((facility) => summarizeQualityNote(facility.id) || "아직 없음")],
    ["공식 운영주체", ...ranked.map((facility) => facility.operator)],
    ["공공정보 기준일", ...ranked.map((facility) => formatDate(facility.sourceDate))]
  ];
  $("#compareTable").innerHTML = `
    <table class="compare-table">
      <thead><tr><th>비교 항목</th>${ranked.map((facility) => `<th><strong>${escapeHtml(facility.name)}</strong><small>${escapeHtml(compactAddress(facility.address))}</small></th>`).join("")}</tr></thead>
      <tbody>${rows.map((row) => `<tr>${row.map((cell, index) => index === 0 ? `<th>${escapeHtml(cell)}</th>` : `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody>
    </table>`;
  $("#compareDialog").showModal();
}

async function shareComparison() {
  const chosen = [...state.compareIds].map((id) => FACILITY_BY_ID.get(id)).filter(Boolean);
  const selected = rankFacilities(chosen, state.priorities, state.sort);
  const text = `[돌봄잇다 센터 비교]\n${selected.map((facility, index) => {
    const family = `가족조건 ${summarizePriorities(state.priorities) || "미설정"}·제공 여부 전화 확인 필요`;
    const insight = evaluationInsight(facility.evaluation);
    const attention = insight ? `방문확인 ${insight.attention.label} ${formatEvaluationScore(insight.attention.score)}` : "평가영역 별도 확인";
    const note = summarizeQualityNote(facility.id, 80);
    const readiness = decisionReadinessFor(facility);
    return `${index + 1}. ${facility.name} — 공단평가 ${facility.evaluation ? `${facility.evaluation.grade}등급·${facility.evaluation.total}점` : "공개내역 미확인"}, ${attention}, ${family}, 결정 준비 ${readiness.completed}/${readiness.total}단계, 다음 행동 ${readiness.next?.label || "가족과 최종 의견 맞추기"}${note ? `, 메모: ${note}` : ""}`;
  }).join("\n")}\n※ 결정 준비는 기관 품질점수가 아닙니다. 공단근거·가족조건·직접확인을 분리해 보세요.`;
  if (navigator.share) {
    try {
      await navigator.share({ title: "주야간보호센터 비교", text });
      return;
    } catch (error) {
      if (error.name === "AbortError") return;
    }
  }
  await copyText(text, "가족에게 보낼 비교 내용을 복사했어요.");
}

function bindPartnerForm() {
  $("#partnerForm").addEventListener("submit", (event) => {
    const facilityName = $("#partnerFacility").value.trim();
    const phone = $("#partnerPhone").value.trim();
    if (!facilityName || !phone || !$("#partnerConsent").checked) return;
    saveLocalRequest("partner-claims", { facilityName, phone, createdAt: new Date().toISOString() });
    showToast("정보 인증 신청을 이 기기에 저장했어요.");
  });
}

function bindMobileView() {
  $$('[data-mobile-view]').forEach((button) => {
    button.addEventListener("click", () => {
      state.mobileView = button.dataset.mobileView;
      $$('[data-mobile-view]').forEach((item) => item.classList.toggle("is-active", item === button));
      $(".finder-layout").classList.toggle("is-map-view", state.mobileView === "map");
      if (state.mobileView === "map") {
        $(".mobile-view-switch").scrollIntoView({ behavior: "smooth", block: "start" });
        requestAnimationFrame(() => {
          careMap.invalidate();
          careMap.fit(visibleFacilities.filter((facility) => !facility.coordinateAnomaly && Number.isFinite(facility.lat) && Number.isFinite(facility.lng)));
        });
      }
    });
  });
}

function bindMapControls() {
  $("#mapTopDetail").addEventListener("click", (event) => {
    if (event.currentTarget.dataset.facilityId) openDetail(event.currentTarget.dataset.facilityId);
  });
  $("#mapResearchButton").addEventListener("click", (event) => {
    state.mapBounds = careMap.getBounds();
    event.currentTarget.classList.remove("is-visible");
    render();
    showToast(`현재 지도 안의 ${visibleFacilities.length}곳만 모았어요.`);
  });
}

function saveLocalRequest(key, record) {
  try {
    const current = JSON.parse(localStorage.getItem(key) || "[]");
    current.push(record);
    localStorage.setItem(key, JSON.stringify(current.slice(-20)));
  } catch {
    // 저장이 제한된 브라우저에서도 화면 흐름은 유지합니다.
  }
}

async function copyText(text, successMessage) {
  try {
    await navigator.clipboard.writeText(text);
    showToast(successMessage);
  } catch {
    const textarea = document.createElement("textarea");
    textarea.value = text;
    textarea.style.position = "fixed";
    textarea.style.opacity = "0";
    document.body.append(textarea);
    textarea.select();
    document.execCommand("copy");
    textarea.remove();
    showToast(successMessage);
  }
}

function showToast(message) {
  const toast = $("#toast");
  clearTimeout(toastTimer);
  toast.textContent = message;
  toast.hidden = false;
  toastTimer = window.setTimeout(() => { toast.hidden = true; }, 2600);
}

function formatDate(date) {
  return String(date || "확인 필요").replaceAll("-", ".");
}

function formatEvaluationScore(score) {
  return Number.isFinite(score) ? `${Number(score).toFixed(1)}점` : "점수 미공개";
}

function formatCompactDate(date) {
  const value = String(date || "");
  return /^\d{8}$/.test(value) ? `${value.slice(0, 4)}.${value.slice(4, 6)}.${value.slice(6, 8)}` : formatDate(value);
}

function formatDistance(distance) {
  return Number.isFinite(distance) ? `${distance.toFixed(1)}km` : "좌표 확인중";
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

// 템플릿과 대화상자에 표시되는 필터 이름을 개발자 도구에서도 확인하기 쉽게 노출합니다.
window.CARE_FINDER_META = Object.freeze({
  filters: FILTER_LABELS,
  nationalFacilityCount: NATIONAL_FACILITIES.length,
  nationalEvaluationCount: NATIONAL_EVALUATIONS.records.length,
  evaluationMatchedCount: NATIONAL_DIRECTORY.stats.evaluationMatchedCount,
  prototype: true
});
})();
/* SOFTM-good-facility 끝: 공식 평가, 가족 생활조건, 방문 확인표를 카드·상세·비교에 반영 (2026-08-28) */
