import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/* SOFTM-static-structure-tests 시작: 프레임워크 없는 HTML·CSS·분리 JS와 네이버 지도 연결 구조 검증 (2026-09-01) */
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");

test("시맨틱 HTML에서 CSS와 역할별 일반 자바스크립트를 분리해 읽는다", () => {
  assert.match(html, /<!doctype html>/i);
  assert.match(html, /<main id="finder">/);
  assert.match(html, /<link rel="stylesheet" href="assets\/css\/styles\.css">/);
  for (const file of ["assets/js/naver-map-config.js", "assets/js/data.js", "assets/js/domain.js", "assets/js/map.js", "assets/js/app.js"]) {
    assert.match(html, new RegExp(`<script src="${file.replaceAll(".", "\\.")}" defer><\\/script>`));
  }
  assert.doesNotMatch(html, /react|vue|angular|svelte|type="module"/i);
});

test("구형 네이버 Maps Client ID를 요청한 ncpClientId 형식으로만 사용한다", () => {
  assert.match(html, /maps\.js\?ncpClientId=p4sjps53pa/);
  assert.doesNotMatch(html, /ncpKeyId|leaflet|unpkg\.com|server\.arcgisonline\.com/i);
  assert.ok(html.indexOf("assets/js/naver-map-config.js") < html.indexOf("maps.js?ncpClientId=p4sjps53pa"));
});

test("전국 시설과 평가 정적자료를 화면 로직보다 먼저 불러온다", () => {
  const facilityIndex = html.indexOf("assets/data/national-facilities.js");
  const evaluationIndex = html.indexOf("assets/data/national-evaluations.js");
  const appIndex = html.indexOf("assets/js/app.js");
  assert.ok(facilityIndex > 0 && evaluationIndex > facilityIndex && appIndex > evaluationIndex);
  assert.match(html, /전국 17개 시·도 5,929곳/);
  assert.match(html, /현재 운영정보의 한계/);
});

test("비용계산과 운영자 신청이 광진구 센터 목록에 고정되지 않는다", () => {
  assert.doesNotMatch(html, /id="costFacility"/);
  assert.match(html, /id="partnerFacility" type="text"/);
});
/* SOFTM-static-structure-tests 끝: 일반 HTML·분리 JS, 전국 범위, 네이버 지도 인증 방식 회귀 방지 (2026-09-01) */
