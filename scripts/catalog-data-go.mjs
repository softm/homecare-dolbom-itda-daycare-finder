/* SOFTM-data-go-catalog 시작: 검색어·유형별 모든 페이지를 수집해 좋은 기관 탐색용 공공데이터 후보를 선별 (2026-08-28) */
import { writeFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

const SEARCH_URL = "https://www.data.go.kr/tcs/dss/selectDataSetList.do";
const DETAIL_ORIGIN = "https://www.data.go.kr";
const PER_PAGE = 100;
const DATA_TYPES = ["FILE", "API", "LINKED"];
const DEFAULT_KEYWORDS = [
  "장기요양",
  "주야간보호",
  "장기요양기관 평가",
  "장기요양기관 상세조회",
  "치매전담 장기요양",
  "재가급여",
  "장기요양 급여비용",
  "장기요양기관 인력현황",
  "장기요양기관 비급여",
  "장기요양기관 프로그램",
  "치매 관련 급여 제공",
  "장기요양기관 행정처분",
  "장기요양기관 부당청구",
  "노인학대 시설",
  "노인 통합돌봄",
  "노인돌봄서비스 기관"
];
const CORE_DATASET_IDS = new Map([
  ["15124763", "전국 주야간보호 기관명·주소·지정일·정원·인력 현황"],
  ["15104801", "전국 기관코드별 공식 평가와 세부 평가영역"],
  ["15059029", "기관코드·지역·기관명 검색"],
  ["15058856", "기관 일반현황·인력·시설·프로그램·비급여 상세"],
  ["15145962", "치매 관련 급여 제공기관 확인"]
]);

const outputPath = new URL("../docs/data-go-catalog.json", import.meta.url);
const keywords = process.env.DATA_GO_CATALOG_KEYWORDS
  ? process.env.DATA_GO_CATALOG_KEYWORDS.split(",").map((keyword) => keyword.trim()).filter(Boolean)
  : DEFAULT_KEYWORDS;
const maxPages = Number(process.env.DATA_GO_CATALOG_MAX_PAGES || 0);

function decodeText(value = "") {
  return value
    .replace(/<br\s*\/?\s*>/gi, " ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;|&#160;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;|&#34;/gi, '"')
    .replace(/&#39;|&apos;/gi, "'")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)))
    .replace(/\s+/g, " ")
    .trim();
}

function parseTotal(html) {
  return Number(html.match(/<p class="tit">[^<]*<span>\s*\((\d+)건\)/)?.[1] || 0);
}

function parseListItems(html, query) {
  return html.split('<div class="apply-result-item">').slice(1).map((block) => {
    const link = block.match(/<a href="(\/data\/(\d+)\/(fileData|openapi|linkedData)\.do)"[^>]*>([\s\S]*?)<\/a>/);
    if (!link) return null;
    const summary = block.match(/<span class="apply-result-summary">([\s\S]*?)<\/span>/)?.[1] || "";
    const categoryBlock = block.match(/<div class="apply-result-category">([\s\S]*?)<\/div>/)?.[1] || "";
    const categories = [...categoryBlock.matchAll(/<span[^>]*>([\s\S]*?)<\/span>/g)].map((match) => decodeText(match[1])).filter(Boolean);
    const metadata = {};
    for (const match of block.matchAll(/<li[^>]*>\s*<strong>([\s\S]*?)<\/strong>([\s\S]*?)<\/li>/g)) {
      metadata[decodeText(match[1])] = decodeText(match[2]);
    }
    return {
      id: link[2],
      url: `${DETAIL_ORIGIN}${link[1]}`,
      kind: query.type,
      title: decodeText(link[4]),
      summary: decodeText(summary),
      provider: metadata["제공기관"] || metadata["제공기관(플랫폼)"] || "",
      updatedAt: metadata["수정일"] || "",
      portalKeywords: (metadata["키워드"] || "").split(",").map((keyword) => keyword.trim()).filter(Boolean),
      categories,
      matchedKeywords: [query.keyword]
    };
  }).filter(Boolean);
}

function searchParams(keyword, type, page) {
  return new URLSearchParams({
    sType: "total",
    dType: type,
    keyword,
    beforeKeyword: keyword,
    sort: "score",
    currentPage: String(page),
    perPage: String(PER_PAGE)
  });
}

async function fetchHtml(url, attempt = 1) {
  const response = await fetch(url, { headers: { "user-agent": "DolbomItdaPublicDataResearch/1.0" } });
  if (response.ok) return response.text();
  if (attempt < 3) {
    await new Promise((resolve) => setTimeout(resolve, 400 * attempt));
    return fetchHtml(url, attempt + 1);
  }
  throw new Error(`공공데이터 검색 실패: HTTP ${response.status} ${url}`);
}

async function collectQuery(keyword, type) {
  const firstUrl = `${SEARCH_URL}?${searchParams(keyword, type, 1)}`;
  const firstHtml = await fetchHtml(firstUrl);
  const total = parseTotal(firstHtml);
  const totalPages = Math.ceil(total / PER_PAGE);
  const pageCount = maxPages > 0 ? Math.min(totalPages, maxPages) : totalPages;
  const records = [];
  for (let page = 1; page <= pageCount; page += 1) {
    const html = page === 1 ? firstHtml : await fetchHtml(`${SEARCH_URL}?${searchParams(keyword, type, page)}`);
    const items = parseListItems(html, { keyword, type });
    const expected = page < totalPages ? PER_PAGE : total % PER_PAGE || (total ? PER_PAGE : 0);
    if (!maxPages && items.length !== expected) {
      throw new Error(`${keyword}/${type} ${page}페이지 파싱 불일치: ${items.length}/${expected}`);
    }
    records.push(...items);
    if (page < pageCount) await new Promise((resolve) => setTimeout(resolve, 90));
  }
  return { keyword, type, total, totalPages, collectedPages: pageCount, collected: records.length, searchUrl: firstUrl, records };
}

function assessDataset(record) {
  const text = `${record.title} ${record.summary} ${record.portalKeywords.join(" ")}`;
  let score = 0;
  const reasons = [];
  const add = (points, reason) => { score += points; reasons.push(reason); };
  if (CORE_DATASET_IDS.has(record.id)) add(80, CORE_DATASET_IDS.get(record.id));
  if (/국민건강보험공단/.test(record.provider)) add(14, "공단 원천자료");
  if (/주야간보호/.test(text)) add(30, "주야간보호 직접 관련");
  if (/평가 결과|평가등급|평가 현황/.test(text)) add(24, "기관 품질 평가 근거");
  if (/검색 서비스|시설별 상세조회|일반현황/.test(text)) add(24, "기관 기본·상세정보 결합");
  if (/치매전담|치매 관련 급여|인지지원/.test(text)) add(20, "치매·인지 적합성 근거");
  if (/인력현황|종사자|요양보호사|간호인력/.test(text)) add(18, "돌봄 인력 근거");
  if (/급여비용|수가|비급여|본인부담/.test(text)) add(17, "비용 투명성 근거");
  if (/행정처분|부당청구|지정취소|노인학대/.test(text)) add(22, "위험 신호 확인 자료");
  if (/등급판정|인정현황|수급자/.test(text)) add(11, "지역 수요·대상자 맥락");
  if (/통합돌봄|재가급여|노인돌봄서비스/.test(text)) add(8, "연계 돌봄 맥락");
  if (record.kind === "API") add(3, "자동 갱신 가능 API");
  const tier = CORE_DATASET_IDS.has(record.id) || score >= 58 ? "core" : score >= 28 ? "support" : score >= 14 ? "review" : "exclude";
  return { score, tier, reasons: [...new Set(reasons)] };
}

const queryResults = [];
for (const keyword of keywords) {
  for (const type of DATA_TYPES) {
    const result = await collectQuery(keyword, type);
    queryResults.push(result);
    process.stdout.write(`${keyword} / ${type}: ${result.collected}/${result.total}\n`);
  }
}

const deduplicated = new Map();
for (const result of queryResults) {
  for (const record of result.records) {
    const current = deduplicated.get(record.url);
    if (current) current.matchedKeywords = [...new Set([...current.matchedKeywords, ...record.matchedKeywords])];
    else deduplicated.set(record.url, record);
  }
}

const datasets = [...deduplicated.values()].map((record) => ({ ...record, ...assessDataset(record) }))
  .sort((left, right) => right.score - left.score || right.updatedAt.localeCompare(left.updatedAt) || left.title.localeCompare(right.title, "ko"));
const querySummary = queryResults.map(({ records, ...summary }) => summary);
const tierCounts = Object.fromEntries(["core", "support", "review", "exclude"].map((tier) => [tier, datasets.filter((record) => record.tier === tier).length]));
const catalog = {
  generatedAt: new Date().toISOString(),
  source: SEARCH_URL,
  keywords,
  dataTypes: DATA_TYPES,
  perPage: PER_PAGE,
  querySummary,
  rawResultCount: querySummary.reduce((sum, query) => sum + query.collected, 0),
  uniqueDatasetCount: datasets.length,
  tierCounts,
  datasets
};

await writeFile(outputPath, `${JSON.stringify(catalog, null, 2)}\n`, "utf8");
process.stdout.write(`완료: ${catalog.rawResultCount}건 수집, ${catalog.uniqueDatasetCount}개 중복 제거 결과를 ${fileURLToPath(outputPath)}에 저장\n`);
/* SOFTM-data-go-catalog 끝: 원문 URL·검색어·선별 근거가 남는 재현 가능한 데이터 카탈로그 생성 (2026-08-28) */
