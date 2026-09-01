/* SOFTM-national-detail-sync 시작: 서비스키를 HTML에 노출하지 않고 공단 기관 일반현황을 배치 결합 (2026-08-28) */
import { readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const DETAIL_API = "https://apis.data.go.kr/B550928/getLtcInsttDetailInfoService02/getGeneralSttusDetailInfoItem02";
const projectRoot = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const evaluationsPath = resolve(projectRoot, "assets/data/national-evaluations.js");
const outputPath = resolve(projectRoot, "assets/data/national-details.js");
const concurrency = Math.min(20, Math.max(1, Number(process.env.NHIS_SYNC_CONCURRENCY) || 10));
const limit = Math.max(0, Number(process.env.NHIS_SYNC_LIMIT) || 0);

function decodedServiceKey(value) {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

function tagValue(xml, ...names) {
  for (const name of names) {
    const match = xml.match(new RegExp(`<${name}>(?:<!\\[CDATA\\[)?([\\s\\S]*?)(?:\\]\\]>)?</${name}>`));
    if (match) return decodeXml(match[1].trim());
  }
  return "";
}

function decodeXml(value) {
  return value
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&quot;", '"')
    .replaceAll("&apos;", "'")
    .replaceAll("&amp;", "&")
    .replace(/&#(\d+);/g, (_, code) => String.fromCodePoint(Number(code)));
}

function institutionType(institutionCode) {
  return institutionCode.startsWith("2-") ? "B03" : "C03";
}

function formatPhone(parts) {
  return parts.filter(Boolean).join("-");
}

function parseDetail(xml, fallback) {
  const resultCode = tagValue(xml, "resultCode");
  if (resultCode === "03") return null;
  if (resultCode && resultCode !== "00") {
    throw new Error(`${resultCode} ${tagValue(xml, "resultMsg") || "공단 API 오류"}`);
  }
  const institutionCode = tagValue(xml, "longTermAdminSym");
  if (!institutionCode) return null;
  return {
    institutionCode: fallback.institutionCode,
    typeCode: tagValue(xml, "adminPttnCd") || fallback.typeCode,
    name: tagValue(xml, "adminNm") || fallback.name,
    phone: formatPhone([
      tagValue(xml, "locTelNo1", "locTelNo_1"),
      tagValue(xml, "locTelNo2", "locTelNo_2"),
      tagValue(xml, "locTelNo3", "locTelNo_3")
    ]),
    postCode: tagValue(xml, "hmPostNo"),
    detailAddress: tagValue(xml, "detailAddr"),
    locationCodes: {
      province: tagValue(xml, "siDoCd"),
      district: tagValue(xml, "siGunGuCd"),
      administrativeDong: tagValue(xml, "HDongCd"),
      legalDong: tagValue(xml, "BDongCd"),
      ri: tagValue(xml, "riCd")
    },
    roadNameCode: tagValue(xml, "roadNmCd"),
    buildingMainNumber: tagValue(xml, "gunmulMlno"),
    buildingSubNumber: tagValue(xml, "gunmulSlno"),
    floor: tagValue(xml, "fl"),
    designatedDate: tagValue(xml, "longTermPeribRgtDt"),
    registeredDate: tagValue(xml, "stpRptDt")
  };
}

async function requestDetail(record, serviceKey, attempt = 1, typeCode = institutionType(record.institutionCode)) {
  const params = new URLSearchParams({
    serviceKey,
    longTermAdminSym: record.institutionCode.replaceAll("-", ""),
    adminPttnCd: typeCode
  });
  try {
    const response = await fetch(`${DETAIL_API}?${params}`);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const detail = parseDetail(await response.text(), { ...record, typeCode });
    const primaryType = institutionType(record.institutionCode);
    if (!detail && typeCode === primaryType) {
      return requestDetail(record, serviceKey, 1, primaryType === "B03" ? "C03" : "B03");
    }
    return detail;
  } catch (error) {
    if (attempt >= 3) throw error;
    await new Promise((resolvePromise) => setTimeout(resolvePromise, attempt * 700));
    return requestDetail(record, serviceKey, attempt + 1, typeCode);
  }
}

async function loadEvaluations() {
  const context = vm.createContext({ console });
  vm.runInContext(await readFile(evaluationsPath, "utf8"), context, { filename: evaluationsPath });
  return context.CARE_NATIONAL_EVALUATIONS;
}

async function syncDetails(records, serviceKey) {
  const results = new Array(records.length);
  let cursor = 0;
  let completed = 0;
  let failed = 0;
  const workers = Array.from({ length: Math.min(concurrency, records.length) }, async () => {
    while (cursor < records.length) {
      const index = cursor;
      cursor += 1;
      try {
        results[index] = await requestDetail(records[index], serviceKey);
      } catch (error) {
        failed += 1;
        console.warn(`[${records[index].institutionCode}] ${error.message}`);
      }
      completed += 1;
      if (completed % 100 === 0 || completed === records.length) {
        console.log(`공단 기관상세 ${completed}/${records.length} 처리 · 실패 ${failed}`);
      }
    }
  });
  await Promise.all(workers);
  return results.filter(Boolean);
}

if (process.argv.includes("--help")) {
  console.log("DATA_GO_KR_SERVICE_KEY=발급키 npm run sync:details");
  console.log("선택: NHIS_SYNC_CONCURRENCY=10, NHIS_SYNC_LIMIT=10");
} else {
  const serviceKey = decodedServiceKey(process.env.DATA_GO_KR_SERVICE_KEY || "");
  if (!serviceKey) throw new Error("DATA_GO_KR_SERVICE_KEY 환경변수에 공공데이터포털 일반 인증키를 넣어주세요.");
  const evaluations = await loadEvaluations();
  const targets = limit ? evaluations.records.slice(0, limit) : evaluations.records;
  const details = await syncDetails(targets, serviceKey);
  if (!details.length) throw new Error("공단 기관상세를 한 건도 받지 못해 기존 정적자료를 유지합니다.");
  const dataset = {
    source: {
      name: "국민건강보험공단_장기요양기관 시설별 상세조회 서비스",
      url: "https://www.data.go.kr/data/15058856/openapi.do",
      generatedAt: new Date().toISOString()
    },
    records: Object.fromEntries(details.map((detail) => [detail.institutionCode, detail]))
  };
  const json = JSON.stringify(dataset).replaceAll("<", "\\u003c");
  const output = `/* SOFTM-national-details: 공단 시설별 상세조회 API 자동 생성, 인증키 미포함·직접 수정 금지 (2026-08-28) */\n(() => {\n  globalThis.CARE_NATIONAL_DETAILS = Object.freeze(${json});\n})();\n`;
  await writeFile(outputPath, output, "utf8");
  console.log(`공단 기관상세 ${details.length.toLocaleString("ko-KR")}곳 생성: ${outputPath}`);
}
/* SOFTM-national-detail-sync 끝: 기관코드별 주소 구성요소·전화·지정일을 안전하게 정적자료로 생성 (2026-08-28) */
