/* SOFTM-quality-evidence 시작: 공단 평가 근거와 좋은 기관 확인 기준을 데이터 모델에 추가 (2026-08-28) */
(() => {
const DATA_SOURCES = {
  facilities: {
    name: "서울특별시 광진구_주야간보호시설 현황",
    date: "2025-03-11",
    url: "https://www.data.go.kr/data/15112280/fileData.do",
    officialFields: ["기관명", "주소", "전화번호", "위도", "경도", "운영주체"]
  },
  policy: {
    name: "2026년도 장기요양 제도개선 및 수가",
    date: "2026-01-01",
    url: "https://www.mohw.go.kr/gallery.es?act=view&bid=0003&list_no=379715&mid=a10505000000"
  },
  evaluations: {
    name: "국민건강보험공단_장기요양기관 평가 결과",
    date: "2026-06-25",
    url: "https://www.data.go.kr/data/15104801/fileData.do",
    officialFields: ["장기요양기관기호", "급여종류", "평가일자", "평가등급", "평가총점", "평가영역"]
  }
};

// 기관명·주소·전화·좌표·운영주체는 위 공공데이터 원문을 그대로 옮겼습니다.
// demo 필드는 검색/비교 기능을 검증하기 위한 예시이며 화면에서 이를 명시합니다.
const FACILITIES = [
  {
    id: "gwangjin-care",
    name: "광진노인보호센터",
    address: "서울특별시 광진구 뚝섬로58길 13 (자양동)",
    phone: "02-458-0350",
    lat: 37.5312745,
    lng: 127.0845994,
    operator: "법인",
    sourceDate: "2025-03-11",
    evaluation: { institutionCode: "2-11215-00012", careType: "주야간보호", date: "2023-07-07", grade: "B", total: 83.55, operation: 85.53, safety: 90.91, rights: 75, process: 79.69, results: 85.33 },
    demo: { slots: 2, hours: "08:00~19:00", saturday: true, transport: true, size: "중형", features: ["transport", "dementia", "rehab", "saturday"], programs: ["인지자극", "균형운동", "가족상담"], meal: 5000, response: "평균 12분" },
    colors: ["#2f715c", "#e0b36d"]
  },
  {
    id: "gwangjin-daycare",
    name: "광진데이케어센터",
    address: "서울특별시 광진구 군자로 88 (군자동)",
    phone: "02-466-6247",
    lat: 37.551077,
    lng: 127.071588,
    operator: "법인",
    sourceDate: "2025-03-11",
    evaluation: { institutionCode: "2-11215-00011", careType: "주야간보호", date: "2023-07-07", grade: "B", total: 86.85, operation: 92.11, safety: 88.64, rights: 83.33, process: 82.03, results: 90.67 },
    demo: { slots: 1, hours: "08:00~20:00", saturday: true, transport: true, size: "대형", features: ["transport", "dementia", "saturday"], programs: ["회상활동", "음악활동", "생활체조"], meal: 5500, response: "평균 8분" },
    colors: ["#315f73", "#c9a66b"]
  },
  {
    id: "gwangjin-seomgim",
    name: "광진섬김주간보호센터",
    address: "서울특별시 광진구 구의강변로 35, 2층 (구의동, 삼진빌딩)",
    phone: "02-2201-8855",
    lat: 37.5338928,
    lng: 127.0913471,
    operator: "개인",
    sourceDate: "2025-03-11",
    evaluation: { institutionCode: "3-11215-00202", careType: "주야간보호", date: "2023-06-09", grade: "B", total: 85.35, operation: 93.42, safety: 85.23, rights: 91.67, process: 78.91, results: 84 },
    demo: { slots: 0, hours: "08:30~18:30", saturday: false, transport: true, size: "소형", features: ["transport", "rehab"], programs: ["관절운동", "미술활동", "산책"], meal: 5000, response: "대기 알림" },
    colors: ["#74604f", "#d29a73"]
  },
  {
    id: "seoul-daycare",
    name: "서울데이케어센터",
    address: "서울특별시 광진구 능동로37길 11, B1·4·5·6층 (중곡동, 세기빌딩)",
    phone: "02-456-9555",
    lat: 37.5580014,
    lng: 127.079048,
    operator: "개인",
    sourceDate: "2025-03-11",
    evaluation: { institutionCode: "2-11215-00293", careType: "주야간보호", date: "2024-10-24", grade: "B", total: 85.85, operation: 78.95, safety: 90.91, rights: 85.42, process: 84.38, results: 90.67 },
    demo: { slots: 3, hours: "07:30~19:30", saturday: true, transport: true, size: "대형", features: ["transport", "dementia", "rehab", "saturday"], programs: ["보행훈련", "인지게임", "작업활동"], meal: 6000, response: "평균 15분" },
    colors: ["#3c625b", "#de7e5d"]
  },
  {
    id: "sangil-daycare",
    name: "상일데이케어센터",
    address: "서울특별시 광진구 자양로42, B1·2·5층 (자양동, 동남빌딩)",
    phone: "02-6404-3330",
    lat: 37.5319122,
    lng: 127.0860817,
    operator: "개인",
    sourceDate: "2025-03-11",
    demo: { slots: 2, hours: "08:00~18:00", saturday: false, transport: true, size: "중형", features: ["transport", "dementia"], programs: ["인지활동", "실버체조", "원예활동"], meal: 5000, response: "평균 18분" },
    colors: ["#5b6c46", "#d5b57d"]
  },
  {
    id: "baeksemanse",
    name: "백세만세데이케어센터",
    address: "서울특별시 광진구 광나루로 556, 4층 (구의동, 씨엔씨빌딩)",
    phone: "02-447-9600",
    lat: 37.5442454,
    lng: 127.091183,
    operator: "개인",
    sourceDate: "2025-03-11",
    evaluation: { institutionCode: "2-11215-00235", careType: "주야간보호", date: "2024-10-25", grade: "A", total: 92.1, operation: 85.53, safety: 94.32, rights: 85.42, process: 97.66, results: 90.67 },
    demo: { slots: 4, hours: "08:00~19:00", saturday: true, transport: true, size: "중형", features: ["transport", "rehab", "saturday"], programs: ["근력운동", "건강체크", "노래교실"], meal: 5500, response: "평균 6분" },
    colors: ["#7a4d42", "#e3b275"]
  },
  {
    id: "pyeonggang-village",
    name: "평강마을 데이케어센터",
    address: "서울특별시 광진구 자양번영로4길 13, 3층 (자양동)",
    phone: "02-453-9103",
    lat: 37.531573,
    lng: 127.0738828,
    operator: "개인",
    sourceDate: "2025-03-11",
    evaluation: { institutionCode: "2-11215-00243", careType: "주야간보호", date: "2024-02-23", grade: "A", total: 94.05, operation: 97.37, safety: 94.32, rights: 91.67, process: 94.53, results: 90.33 },
    demo: { slots: 1, hours: "08:30~18:30", saturday: false, transport: true, size: "소형", features: ["transport", "dementia"], programs: ["회상대화", "공예활동", "건강체조"], meal: 4500, response: "평균 21분" },
    colors: ["#32566d", "#b5a26c"]
  },
  {
    id: "thelove-daycare",
    name: "더사랑데이케어센터",
    address: "서울특별시 광진구 아차산로 441, 4층 (구의동)",
    phone: "02-2201-6001",
    lat: 37.53961,
    lng: 127.09165,
    operator: "법인",
    sourceDate: "2025-03-11",
    evaluation: { institutionCode: "2-11215-00275", careType: "주야간보호", date: "2023-07-10", grade: "D", total: 69.8, operation: 48.68, safety: 77.27, rights: 68.75, process: 75, results: 75.33 },
    demo: { slots: 0, hours: "08:00~19:30", saturday: true, transport: true, size: "대형", features: ["transport", "dementia", "rehab", "saturday"], programs: ["인지재활", "보행운동", "가족참여"], meal: 6000, response: "대기 알림" },
    colors: ["#5d486b", "#df9d83"]
  },
  {
    id: "gunja-yonsei",
    name: "군자 연세데이케어센터",
    address: "서울특별시 광진구 군자로 108, 4층 (군자동, 군자빌딩)",
    phone: "02-6015-1865",
    lat: 37.55278,
    lng: 127.07202,
    operator: "개인",
    sourceDate: "2025-03-11",
    evaluation: { institutionCode: "2-11215-00274", careType: "주야간보호", date: "2023-08-14", grade: "C", total: 70.8, operation: 76.32, safety: 78.41, rights: 75, process: 55.47, results: 82 },
    demo: { slots: 2, hours: "08:00~18:30", saturday: false, transport: true, size: "중형", features: ["transport", "rehab"], programs: ["통증완화운동", "두뇌활동", "음악교실"], meal: 5500, response: "평균 10분" },
    colors: ["#486a73", "#d8bb88"]
  },
  {
    id: "aplus-gwangjin",
    name: "A+광진노인재가복지센터",
    address: "서울특별시 광진구 광나루로 562, 3·4·5층 (구의동)",
    phone: "02-456-2333",
    lat: 37.54423,
    lng: 127.0918,
    operator: "개인",
    sourceDate: "2025-03-11",
    demo: { slots: 5, hours: "07:30~20:00", saturday: true, transport: true, size: "대형", features: ["transport", "dementia", "rehab", "saturday"], programs: ["기능회복", "인지자극", "현실인식훈련"], meal: 6000, response: "평균 5분" },
    colors: ["#285e4b", "#de845f"]
  },
  {
    id: "thehappy-daycare",
    name: "더행복데이케어센터",
    address: "서울특별시 광진구 뚝섬로56길 40, 3·4층 (자양동)",
    phone: "02-2201-8005",
    lat: 37.5902,
    lng: 127.08252,
    coordinateAnomaly: true,
    operator: "법인",
    sourceDate: "2025-03-11",
    evaluation: { institutionCode: "2-11215-00214", careType: "주야간보호", date: "2023-07-10", grade: "D", total: 60.35, operation: 61.84, safety: 56.82, rights: 79.17, process: 46.88, results: 77.33 },
    demo: { slots: 1, hours: "08:30~19:00", saturday: true, transport: false, size: "중형", features: ["dementia", "saturday"], programs: ["인지놀이", "미술치료", "생활운동"], meal: 5000, response: "평균 14분" },
    colors: ["#5b6578", "#dca879"]
  },
  {
    id: "evergreen-care",
    name: "늘푸른돌봄센터",
    address: "서울특별시 광진구 용마산로8길 65 (중곡동)",
    phone: "02-461-8373",
    lat: 37.559699,
    lng: 127.091459,
    operator: "법인",
    sourceDate: "2025-03-11",
    demo: { slots: 3, hours: "08:00~18:30", saturday: false, transport: true, size: "중형", features: ["transport", "rehab"], programs: ["낙상예방", "걷기활동", "기억회상"], meal: 5000, response: "평균 9분" },
    colors: ["#4e7044", "#c99c67"]
  },
  {
    id: "good-daycare",
    name: "굿데이케어센터",
    address: "서울특별시 광진구 용마산로 106 (중곡동)",
    phone: "02-456-8168",
    lat: 37.563099,
    lng: 127.08721,
    operator: "개인",
    sourceDate: "2025-03-11",
    demo: { slots: 0, hours: "08:00~19:00", saturday: true, transport: true, size: "소형", features: ["transport", "dementia", "saturday"], programs: ["두뇌건강", "음악활동", "실버체조"], meal: 4500, response: "대기 알림" },
    colors: ["#4a5f63", "#d4846c"]
  }
];

const PROVINCES = [
  "서울특별시", "부산광역시", "대구광역시", "인천광역시", "광주광역시", "대전광역시", "울산광역시", "세종특별자치시", "경기도", "강원특별자치도", "충청북도", "충청남도", "전북특별자치도", "전라남도", "경상북도", "경상남도", "제주특별자치도"
];

const SEOUL_DISTRICTS = [
  "전체", "강남구", "강동구", "강북구", "강서구", "관악구", "광진구", "구로구", "금천구", "노원구", "도봉구", "동대문구", "동작구", "마포구", "서대문구", "서초구", "성동구", "성북구", "송파구", "양천구", "영등포구", "용산구", "은평구", "종로구", "중구", "중랑구"
];

const CARE_RATES_2026 = {
  "3-6": { "1": 41820, "2": 38720, "3": 35740, "4": 34120, "5": 32490, cognitive: 32490 },
  "6-8": { "1": 56060, "2": 51930, "3": 47940, "4": 46300, "5": 44650, cognitive: 44650 },
  "8-10": { "1": 69730, "2": 64590, "3": 59640, "4": 58010, "5": 56360, cognitive: 56360 },
  "10-13": { "1": 76820, "2": 71160, "3": 65750, "4": 64090, "5": 62460, cognitive: 56360 },
  "13+": { "1": 82370, "2": 76310, "3": 70500, "4": 68860, "5": 67240, cognitive: 56360 }
};

const HOME_CARE_LIMITS_2026 = {
  "1": 2512900,
  "2": 2331200,
  "3": 1528200,
  "4": 1409700,
  "5": 1208900,
  cognitive: 676320
};

const DURATION_LABELS = {
  "3-6": "3~6시간",
  "6-8": "6~8시간",
  "8-10": "8~10시간",
  "10-13": "10~13시간",
  "13+": "13시간 초과"
};

const GRADE_LABELS = {
  "1": "1등급",
  "2": "2등급",
  "3": "3등급",
  "4": "4등급",
  "5": "5등급",
  cognitive: "인지지원등급"
};

const FILTER_LABELS = {
  topRated: "공단평가 A·B",
  qualityTotal85: "평가총점 85점 이상",
  safety85: "환경·안전 85점 이상",
  rights85: "권리보장 85점 이상",
  balanced80: "핵심영역 모두 80점 이상",
  official: "공공데이터 확인",
  evaluation2024: "2024년 이후 평가"
};

const PRIORITY_LABELS = {
  distance: "가까운 거리",
  transport: "송영차량",
  dementia: "인지·치매",
  mobility: "이동 지원",
  dailySupport: "생활 지원",
  saturday: "토요일"
};

const QUALITY_CHECKS = [
  { id: "operation", title: "현재 운영", question: "공단 기관찾기와 전화로 현재 운영·주야간보호 제공 여부를 확인했나요?" },
  { id: "evaluation", title: "공단 평가", question: "평가등급뿐 아니라 낮은 평가영역과 개선 여부를 확인했나요?" },
  { id: "transport", title: "송영 부담", question: "우리 집까지 송영 가능 여부와 편도 예상 탑승시간을 확인했나요?" },
  { id: "staffing", title: "돌봄 인력", question: "실제 이용시간대의 요양보호사·간호인력 배치를 물어봤나요?" },
  { id: "respect", title: "존중과 선택", question: "어르신의 거부·선택을 기다리고 대체활동을 제공하는지 관찰했나요?" },
  { id: "dailyCare", title: "하루 돌봄", question: "어르신의 식사·화장실·이동·휴식 요구를 어떻게 기록하고 인계하는지 확인했나요?" },
  { id: "safety", title: "안전 대응", question: "낙상·응급상황·투약 사고 대응 절차를 확인했나요?" },
  { id: "communication", title: "가족 소통", question: "하루 특이사항과 불편 접수·처리 결과를 어떤 방식으로 공유하는지 확인했나요?" },
  { id: "cost", title: "비용 투명성", question: "식비·간식비·가산을 포함한 월 예상액을 서면으로 받았나요?" }
];

globalThis.CARE_DATA = Object.freeze({
  DATA_SOURCES,
  FACILITIES,
  PROVINCES,
  SEOUL_DISTRICTS,
  CARE_RATES_2026,
  HOME_CARE_LIMITS_2026,
  DURATION_LABELS,
  GRADE_LABELS,
  FILTER_LABELS,
  PRIORITY_LABELS,
  QUALITY_CHECKS
});
})();
/* SOFTM-quality-evidence 끝: 공식 평가와 방문 확인 기준을 전역 데이터로 제공 (2026-08-28) */
