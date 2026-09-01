/* SOFTM-naver-map-auth 시작: 네이버 지도 SDK보다 먼저 구형 Client ID 인증 실패 상태를 수집 (2026-09-01) */
(() => {
  const status = { authenticationFailed: false };

  window.CARE_NAVER_MAP_STATUS = status;
  window.navermap_authFailure = () => {
    status.authenticationFailed = true;
    window.dispatchEvent(new CustomEvent("care:naver-map-auth-failure"));
  };
})();
/* SOFTM-naver-map-auth 끝: 인증 오류를 지도 모듈의 사용자 안내로 연결 (2026-09-01) */
