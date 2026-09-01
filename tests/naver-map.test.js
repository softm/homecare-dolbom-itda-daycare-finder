import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

/* SOFTM-naver-map-tests 시작: 네이버 지도 어댑터와 인증 실패 처리의 정적 계약 검증 (2026-09-01) */
const mapSource = readFileSync(new URL("../assets/js/map.js", import.meta.url), "utf8");
const configSource = readFileSync(new URL("../assets/js/naver-map-config.js", import.meta.url), "utf8");

test("네이버 지도·마커·이벤트 API로 지도 어댑터를 구성한다", () => {
  assert.match(mapSource, /new maps\.Map/);
  assert.match(mapSource, /new maps\.Marker/);
  assert.match(mapSource, /maps\.Event\.addListener/);
  assert.match(mapSource, /map\.fitBounds/);
  assert.match(mapSource, /bounds\.hasLatLng/);
  assert.doesNotMatch(mapSource, /window\.L\b/);
  assert.doesNotMatch(mapSource, /tileLayer|arcgis/i);
});

test("화면 로직이 사용하던 지도 계약과 인증 실패 안내를 유지한다", () => {
  for (const method of ["update", "fit", "focus", "invalidate", "getBounds"]) {
    assert.match(mapSource, new RegExp(`\\b${method}\\b`));
  }
  assert.match(configSource, /window\.navermap_authFailure/);
  assert.match(configSource, /care:naver-map-auth-failure/);
  assert.match(mapSource, /http:\/\/localhost:4173/);
});
/* SOFTM-naver-map-tests 끝: Leaflet 회귀와 ncpClientId 인증 오류의 무응답 상태 방지 (2026-09-01) */
