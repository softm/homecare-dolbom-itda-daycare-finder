## 한눈·해요 공통 개발 기준 (작업 전 필수 참조)

- 모든 신규 개발·수정·검토 작업을 시작하기 전에 [중앙 AGENTS.md](https://github.com/softm/hannun-development-standards/blob/main/AGENTS.md), [COMMON-LIBRARIES.md](https://github.com/softm/hannun-development-standards/blob/main/COMMON-LIBRARIES.md), [library-inventory.json](https://github.com/softm/hannun-development-standards/blob/main/library-inventory.json), [WEB-MAP.md](https://github.com/softm/hannun-development-standards/blob/main/WEB-MAP.md) 및 해당 분야의 세부 지침을 우선 확인한다.
- 대상 서비스 최신 main과 현재 적용된 공통 라이브러리의 실제 버전/commit, 공개 API, 호환성 및 중복 구현을 먼저 확인한다. 재사용 기능은 독립 공통 모듈을 우선 사용하며 전체 앱 템플릿이나 공통 소스를 복제하지 않는다.
- 중앙 기준을 접근할 수 없으면 해당 사실을 기록하고 기존 pin과 서비스 동작을 유지한다. 사용자 최신 지시 및 서비스별 승인된 예외를 우선하며 고유 기능·데이터·테마·운영 설정은 보존한다.
- 공통 라이브러리 변경은 호환성, 고정 버전, 검증 및 롤백을 기록한다. main 병합·운영 배포·릴리스·앱 게시·광고/인증 변경은 별도 요청 범위에서만 수행한다.

## 공통
- 중요한 내용으로 판단한 경우, AGENTS.md에 내용 추가
- 코드를 수정,추가한 경우 한줄 변경은 코드 끝에 한줄 주석으로 수정한 내용 (설명 + 날짜)과 함께 표시 (prefix : SOFTM-"키워드"), 여러줄일 경우 블럭주석으로 시작과 끝영역을 표시하고 주석처리한다.
- 수정한 경우 검증 후 변경사항을 커밋하고 git에 푸시한다.
- 설명은 한글로 해줘
- "커밋해줘","커밋" 명령시 : Git Commit message Rule : "codex_" + versionCode + "_" + "수정내용" + "_날짜시분초"

## 서비스 핵심
- 사용자가 기관을 많이 보는 것보다 좋은 기관을 쉽게 찾고 판단하도록 돕는 것을 최우선으로 한다.
- 공단 평가, 가족 생활조건 적합도, 방문 후 직접 확인 내용을 서로 다른 근거로 구분해 보여준다.
- 평가 공개내역이 없는 기관을 낮은 품질로 단정하지 않고 미확인 상태와 추가 확인 방법을 안내한다.
- 공단 세부 평가영역은 가장 높은 강점과 가장 낮아 방문 때 확인할 영역을 함께 보여주며, 서비스의 점수 기준을 공단의 공식 인증처럼 표현하지 않는다.
- 평가파일 갱신일과 개별 기관 평가일을 구분하고, 공개평가가 현재 운영 여부나 품질을 보증하는 것처럼 표현하지 않는다.
- 최종 후보에는 공단 기관찾기·전화로 현재 운영과 주야간보호 제공 여부를 재확인하는 절차를 포함한다.
- 전국 기관 모수는 공단 시설별 현황의 B03·C03를 사용하고 기관코드로 평가를 결합한다. 정원은 잔여석, 인력 공개값은 실제 시간대 배치나 품질점수로 사용하지 않는다.
- 운영시간·송영·프로그램·신규 이용 가능 여부처럼 최신 전국 원천이 없는 값은 자연 순위와 필터에 사용하지 않고 같은 전화·방문 질문으로 확인한다.

## 지도 연동
- 네이버 지도는 구형 Maps Client ID `p4sjps53pa`를 사용하므로 SDK 쿼리는 `ncpClientId=p4sjps53pa`를 유지한다. ID를 새 형식으로 재발급하거나 이전하기 전에는 `ncpKeyId`로 임의 변경하지 않는다.
- 지도 검증은 `file://`이 아니라 `npm run serve`로 실행한 `http://localhost:4173`에서 하고, 네이버 클라우드 콘솔의 Web 서비스 URL에는 포트를 제외한 `http://localhost`를 등록한다.
<!-- SOFTM-naver-map-rule: 네이버 구형 Client ID 형식과 로컬 허용 URL을 프로젝트 규칙으로 고정 (2026-09-01) -->
