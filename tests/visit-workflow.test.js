import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/* SOFTM-visit-workflow-tests 시작: 방문 기록·공유·인쇄 흐름의 정적 구조를 검증 (2026-08-28) */
const appSource = readFileSync(new URL("../assets/js/app.js", import.meta.url), "utf8");
const htmlSource = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const cssSource = readFileSync(new URL("../assets/css/styles.css", import.meta.url), "utf8");

test("기관별 방문 메모를 현재 브라우저 저장소에만 보관한다", () => {
  assert.match(appSource, /localStorage\.getItem\("care-quality-notes"\)/);
  assert.match(appSource, /localStorage\.setItem\("care-quality-notes"/);
  assert.match(appSource, /data-quality-note/);
  assert.match(appSource, /민감정보는 적지 마세요/);
});

test("공단 기관찾기에서 현재 운영을 확인할 조회 정보를 제공한다", () => {
  assert.match(appSource, /selectLtcoSrch\.web\?menuId=npe0000000650/);
  assert.match(appSource, /data-copy-official-identity/);
  assert.match(appSource, /기관코드:/);
  assert.match(appSource, /copyOfficialIdentity/);
});

test("확인표 공유 내용과 후보 비교에 방문 메모가 포함된다", () => {
  assert.match(appSource, /\[전화·방문 메모\]/);
  assert.match(appSource, /\["전화·방문 메모"/);
  assert.match(appSource, /summarizeQualityNote\(facility\.id/);
});

test("공단·가족조건·직접확인과 결정 준비를 품질점수 없이 구분한다", () => {
  assert.match(appSource, /공단 공개근거/);
  assert.match(appSource, /가족 생활조건/);
  assert.match(appSource, /전화·방문 확인/);
  assert.match(appSource, /기관 품질점수가 아닙니다/);
  assert.doesNotMatch(appSource, /가족핏 \$\{/);
});

test("별도 인쇄 영역과 A4 방문 준비표 스타일을 제공한다", () => {
  assert.match(htmlSource, /id="printArea"/);
  assert.match(appSource, /function printQualityChecklist/);
  assert.match(appSource, /window\.print\(\)/);
  assert.match(cssSource, /@media print/);
  assert.match(cssSource, /size: A4/);
});
/* SOFTM-visit-workflow-tests 끝: 온라인 후보가 오프라인 방문 판단으로 이어지는지 회귀 방지 (2026-08-28) */
