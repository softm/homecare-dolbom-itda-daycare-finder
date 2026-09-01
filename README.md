# 돌봄잇다 — 전국 주야간보호센터 결정 지원

프레임워크 없이 `index.html`, CSS, 역할별 일반 JavaScript로 만든 정적 웹 서비스입니다. 국민건강보험공단의 전국 주야간보호 시설현황 5,929곳을 시·도와 시·군·구별로 찾고, 기관코드가 일치하는 최신 공개평가 3,383곳을 함께 볼 수 있습니다. 공개평가가 연결되지 않은 2,546곳은 낮은 품질로 처리하지 않고 `평가 공개내역 미확인`으로 안내합니다.

핵심은 목록을 많이 보여주는 것이 아니라 오늘 전화할 후보 3곳을 만드는 것입니다. 공단 공개근거, 가족 생활조건, 전화·방문 확인을 서로 다른 근거로 보여주고, 같은 질문으로 전화·방문한 진행상태를 `결정 준비 4단계`로 표시합니다. 이 진행상태는 기관 품질점수가 아닙니다.

## 실행과 확인

네이버 지도 인증을 위해 `index.html`을 파일로 직접 열지 않고 아래 명령으로 로컬 웹 주소를 실행합니다.

```bash
npm run serve
```

브라우저에서 `http://localhost:4173`에 접속합니다. 네이버 클라우드 콘솔의 Maps Web 서비스 URL에는 포트와 경로를 제외한 `http://localhost`를 등록해야 합니다. 현재 지도는 구형 Maps Client ID이므로 SDK 주소에 `ncpClientId=p4sjps53pa`를 사용하며, ID를 새 형식으로 재발급하거나 이전하기 전에는 `ncpKeyId`로 바꾸지 않습니다.

자동검증은 다음과 같습니다.

```bash
npm test
```

## 데이터 갱신

공공데이터포털 16개 검색어의 파일·Open API·연계데이터 모든 페이지를 다시 조사합니다.

```bash
npm run catalog:data-go
```

서비스키 없이 공단 평가와 전국 시설현황 정적자료를 다시 만들 수 있습니다.

```bash
npm run sync:evaluations
npm run sync:facilities
```

`sync:facilities`는 `openpyxl`이 필요하고 macOS Python의 인증서 저장소가 비어 있을 때는 `certifi`를 사용합니다. 이미 내려받은 원문이 있으면 `FACILITY_XLSX_PATH`로 지정할 수 있습니다.

공공데이터포털에서 `장기요양기관 시설별 상세조회 서비스` 활용신청 후 받은 일반 인증키가 있으면 전국 전화·추가 상세정보를 기관코드로 결합할 수 있습니다. 인증키는 생성 파일과 HTML에 저장하지 않습니다.

```bash
DATA_GO_KR_SERVICE_KEY="발급받은 일반 인증키" npm run sync:details
```

## 주요 파일

- `assets/data/national-facilities.js`: 공단 시설별 현황에서 생성한 전국 5,929곳
- `assets/data/national-evaluations.js`: 공단 평가결과에서 생성한 최신 주야간보호 평가 3,944곳
- `assets/js/data.js`: 광진구 지도 보강정보, 2026 수가표, 확인 질문
- `assets/js/domain.js`: 평가 필터·정렬, 비용, 결정 준비 상태 계산
- `assets/js/naver-map-config.js`: 네이버 지도 인증 실패 감지
- `assets/js/map.js`: 네이버 지도·마커와 지도영역 검색 어댑터
- `assets/js/app.js`: 전국 검색, 상세, 후보 3곳, 비교·공유·인쇄
- `scripts/catalog-data-go.mjs`: 키워드·유형·모든 페이지 조사 및 선별
- `scripts/sync-national-facilities.py`: 전국 시설현황 XLSX 정규화
- `docs/data-selection.md`: 검색 결과와 선정 근거
- `docs/app-plan.md`: 제품·UX·심리·수익·마케팅 기획서
- `docs/research.md`: 구현에 적용한 조사 결론

## 데이터 해석 원칙

- 시설현황 기준일은 2026-06-10, 포털 수정일은 2026-07-23입니다.
- 정원 5,751곳과 인력 5,928곳의 공개값은 현재 현원, 실제 근무배치, 충분한 인력 또는 품질을 뜻하지 않습니다.
- 평가자료 갱신일과 개별 기관 평가일을 분리합니다. 공개평가는 현재 운영이나 품질을 보증하지 않습니다.
- 공공 원문에 없는 운영시간·송영·프로그램·잔여석은 전국 순위나 필터에 사용하지 않습니다.
- 최종 후보는 공단 기관찾기와 센터 전화로 현재 운영·주야간보호 제공·신규 이용 가능 여부를 다시 확인해야 합니다.
- 전화·방문 메모는 현재 브라우저에만 저장합니다. 이름·질병·연락처 같은 개인정보와 민감정보를 기록하지 않는 것을 전제로 합니다.

<!-- SOFTM-readme-national: 전국 시설현황·평가 결합과 근거 중심 결정 흐름을 문서화 (2026-08-28) -->
<!-- SOFTM-readme-naver-map: 구형 ncpClientId와 localhost 실행·허용 URL 기준을 문서화 (2026-09-01) -->
