/* SOFTM-national-evaluation-sync 시작: 공단 평가 CSV에서 전국 주야간보호 최신 평가를 생성 (2026-08-28) */
import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const DATASET_PAGE = "https://www.data.go.kr/data/15104801/fileData.do";
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const outputPath = resolve(projectRoot, "assets/data/national-evaluations.js");

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (character === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (character === "," && !quoted) {
      row.push(field.trim());
      field = "";
    } else if ((character === "\n" || character === "\r") && !quoted) {
      if (character === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field.trim());
      if (row.some(Boolean)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += character;
    }
  }

  if (field || row.length) {
    row.push(field.trim());
    rows.push(row);
  }
  return rows;
}

function toNumber(value) {
  if (value === "" || value == null) return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
}

function normalizedRecord(row, indexByName) {
  const value = (name) => row[indexByName.get(name)] ?? "";
  return {
    institutionCode: value("장기요양기관기호"),
    name: value("장기요양기관명"),
    careType: value("급여종류").replace(/^\d+\./, ""),
    operator: value("설립주체"),
    province: value("관할시도명"),
    district: value("관할시군구명"),
    evaluation: {
      cycle: value("평가구분"),
      date: value("평가일자"),
      grade: value("평가등급"),
      total: toNumber(value("평가총점")),
      operation: toNumber(value("기관운영")) ?? toNumber(value("기관운영(2025)")),
      safety: toNumber(value("환경및안전")),
      rights: toNumber(value("수급자권리보장")),
      process: toNumber(value("급여제공과정")),
      results: toNumber(value("급여제공결과")) ?? toNumber(value("서비스결과(2025)")),
      respect: toNumber(value("수급자존중(2025)")),
      service: toNumber(value("서비스제공(2025)"))
    }
  };
}

function gradeRank(grade) {
  return ({ A: 5, B: 4, C: 3, D: 2, E: 1 })[grade] || 0;
}

function buildDataset(csvText, sourceDate) {
  const [header, ...rows] = parseCsv(csvText.replace(/^\uFEFF/, ""));
  const indexByName = new Map(header.map((name, index) => [name, index]));
  const required = ["장기요양기관기호", "장기요양기관명", "급여종류", "관할시도명", "관할시군구명", "평가일자", "평가등급"];
  const missing = required.filter((name) => !indexByName.has(name));
  if (missing.length) throw new Error(`평가 CSV 필수 열이 없습니다: ${missing.join(", ")}`);

  const latestByInstitution = new Map();
  rows.forEach((row) => {
    const record = normalizedRecord(row, indexByName);
    if (record.careType !== "주야간보호" || !record.institutionCode || !record.name) return;
    const previous = latestByInstitution.get(record.institutionCode);
    if (!previous || record.evaluation.date > previous.evaluation.date) {
      latestByInstitution.set(record.institutionCode, record);
    }
  });

  const records = [...latestByInstitution.values()].sort((a, b) => (
    a.province.localeCompare(b.province, "ko")
    || a.district.localeCompare(b.district, "ko")
    || gradeRank(b.evaluation.grade) - gradeRank(a.evaluation.grade)
    || (b.evaluation.total || 0) - (a.evaluation.total || 0)
    || a.name.localeCompare(b.name, "ko")
  ));

  const regions = {};
  records.forEach((record) => {
    if (!regions[record.province]) regions[record.province] = new Set();
    regions[record.province].add(record.district);
  });

  return {
    source: {
      name: "국민건강보험공단_장기요양기관 평가 결과",
      url: DATASET_PAGE,
      date: sourceDate,
      scope: "주야간보호 최신 공개 평가"
    },
    regions: Object.fromEntries(Object.entries(regions).map(([province, districts]) => [province, [...districts].sort((a, b) => a.localeCompare(b, "ko"))])),
    records
  };
}

async function fetchSource() {
  const pageResponse = await fetch(DATASET_PAGE);
  if (!pageResponse.ok) throw new Error(`평가 데이터 페이지 조회 실패: ${pageResponse.status}`);
  const pageHtml = await pageResponse.text();
  const contentUrl = pageHtml.match(/"contentUrl"\s*:\s*"([^"]+)"/)?.[1]?.replaceAll("&amp;", "&");
  const sourceDate = pageHtml.match(/국민건강보험공단_장기요양기관 평가 결과_(\d{8})/)?.[1];
  if (!contentUrl || !sourceDate) throw new Error("평가 원문 다운로드 주소 또는 기준일을 찾지 못했습니다.");

  const csvResponse = await fetch(contentUrl);
  if (!csvResponse.ok) throw new Error(`평가 CSV 다운로드 실패: ${csvResponse.status}`);
  const bytes = await csvResponse.arrayBuffer();
  return {
    csvText: new TextDecoder("euc-kr").decode(bytes),
    sourceDate: `${sourceDate.slice(0, 4)}-${sourceDate.slice(4, 6)}-${sourceDate.slice(6, 8)}`
  };
}

const source = await fetchSource();
const dataset = buildDataset(source.csvText, source.sourceDate);
const json = JSON.stringify(dataset).replaceAll("<", "\\u003c");
const output = `/* SOFTM-national-evaluations: 공단 ${dataset.source.date} 원문에서 자동 생성, 직접 수정 금지 (2026-08-28) */\n(() => {\n  globalThis.CARE_NATIONAL_EVALUATIONS = Object.freeze(${json});\n})();\n`;
await mkdir(dirname(outputPath), { recursive: true });
await writeFile(outputPath, output, "utf8");
console.log(`전국 주야간보호 평가 ${dataset.records.length.toLocaleString("ko-KR")}곳 생성: ${outputPath}`);
/* SOFTM-national-evaluation-sync 끝: 공식 CSV 기반 재현 가능한 전국 평가 데이터 생성 (2026-08-28) */
