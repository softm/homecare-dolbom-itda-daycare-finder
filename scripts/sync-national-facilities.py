# SOFTM-national-facility-sync 시작: 공단 XLSX에서 전국 주야간보호 일반현황·정원·인력을 정적 앱 데이터로 생성 (2026-08-28)
import json
import os
import re
import ssl
import tempfile
import urllib.parse
import urllib.request
from collections import defaultdict
from pathlib import Path

# SOFTM-ca-bundle 시작: macOS Python의 시스템 인증서 누락 시에도 검증을 끄지 않고 공인 CA 사용 (2026-08-28)
try:
    import certifi
    SSL_CONTEXT = ssl.create_default_context(cafile=certifi.where())
except ImportError:
    SSL_CONTEXT = ssl.create_default_context()
# SOFTM-ca-bundle 끝: 공공데이터 HTTPS 다운로드의 인증서 검증 경로 고정 (2026-08-28)

try:
    from openpyxl import load_workbook
except ImportError as error:
    raise SystemExit("openpyxl이 필요합니다. python3 -m pip install openpyxl 후 다시 실행하세요.") from error


PROJECT_ROOT = Path(__file__).resolve().parents[1]
OUTPUT_PATH = PROJECT_ROOT / "assets" / "data" / "national-facilities.js"
EVALUATION_PATH = PROJECT_ROOT / "assets" / "data" / "national-evaluations.js"
DETAIL_PAGE = "https://www.data.go.kr/data/15124763/fileData.do?recommendDataYn=Y"
DOWNLOAD_INFO_URL = "https://www.data.go.kr/tcs/dss/selectFileDataDownload.do"
DOWNLOAD_URL = "https://www.data.go.kr/cmm/cmm/fileDownload.do"
SOURCE_DATE = "2026-06-10"
SOURCE_UPDATED_AT = "2026-07-23"
DAY_CARE_CODES = {"B03", "C03"}
STAFF_FIELDS = {
    3: "director",
    5: "socialWorker",
    8: "nurse",
    9: "nursingAssistant",
    11: "physicalTherapist",
    12: "occupationalTherapist",
    13: "careWorker",
}


def text(value):
    return "" if value is None else str(value).strip()


def compact_space(value):
    return re.sub(r"\s+", " ", text(value))


def date_value(value):
    raw = re.sub(r"\D", "", text(value))
    return f"{raw[:4]}-{raw[4:6]}-{raw[6:8]}" if len(raw) == 8 else ""


def evaluation_code(code):
    raw = re.sub(r"\D", "", text(code))
    return f"{raw[0]}-{raw[1:6]}-{raw[6:11]}" if len(raw) == 11 else raw


def derive_region(locality):
    tokens = compact_space(locality).split(" ")
    province = tokens[0] if tokens else ""
    if province == "세종특별자치시":
        return province, ""
    if len(tokens) >= 3 and tokens[1].endswith("시") and tokens[2].endswith("구"):
        return province, f"{tokens[1]} {tokens[2]}"
    return province, tokens[1] if len(tokens) > 1 else ""


def fetch_bytes(url, data=None, headers=None):
    request = urllib.request.Request(url, data=data, headers=headers or {})
    with urllib.request.urlopen(request, timeout=90, context=SSL_CONTEXT) as response:
        return response.read()


def download_source_xlsx():
    detail_html = fetch_bytes(DETAIL_PAGE).decode("utf-8", errors="replace")
    detail_match = re.search(r"fn_fileDataDown\('15124763',\s*'([^']+)'", detail_html)
    if not detail_match:
        raise RuntimeError("공공데이터포털 상세 식별자를 찾지 못했습니다.")
    form = urllib.parse.urlencode({
        "publicDataPk": "15124763",
        "publicDataDetailPk": detail_match.group(1),
        "atchFileId": "",
        "fileDetailSn": "1",
        "publicDataTyCode": "PR0051",
    }).encode("utf-8")
    info = json.loads(fetch_bytes(DOWNLOAD_INFO_URL, data=form, headers={
        "Content-Type": "application/x-www-form-urlencoded; charset=UTF-8",
        "X-Requested-With": "XMLHttpRequest",
        "Referer": DETAIL_PAGE,
    }).decode("utf-8"))
    if not info.get("status"):
        raise RuntimeError("공공데이터포털 다운로드 정보를 받지 못했습니다.")
    query = urllib.parse.urlencode({
        "atchFileId": info["atchFileId"],
        "fileDetailSn": info["fileDetailSn"],
    })
    return fetch_bytes(f"{DOWNLOAD_URL}?{query}")


def load_evaluation_codes():
    source = EVALUATION_PATH.read_text(encoding="utf-8")
    match = re.search(r"Object\.freeze\((\{.*\})\);", source)
    if not match:
        raise RuntimeError("전국 평가 데이터 JSON을 읽지 못했습니다.")
    records = json.loads(match.group(1))["records"]
    return {text(record["institutionCode"]): record for record in records}


source_override = os.environ.get("FACILITY_XLSX_PATH", "").strip()
temporary_path = None
if source_override:
    workbook_path = Path(source_override).expanduser().resolve()
else:
    source_bytes = download_source_xlsx()
    temporary = tempfile.NamedTemporaryFile(prefix="care-facilities-", suffix=".xlsx", delete=False)
    temporary.write(source_bytes)
    temporary.close()
    temporary_path = Path(temporary.name)
    workbook_path = temporary_path

try:
    workbook = load_workbook(workbook_path, read_only=True, data_only=True)
    general = {}
    for row in workbook["일반현황"].iter_rows(min_row=2, values_only=True):
        code = text(row[0])
        if not code:
            continue
        # SOFTM-region-fallback: 법정동 문자열이 비어 있는 1건도 공식 주소로 시·도를 복구 (2026-08-28)
        province, district = derive_region(row[6] or row[9])
        general[code] = {
            "institutionCode": evaluation_code(code),
            "rawInstitutionCode": code,
            "name": compact_space(row[1]),
            "postalCode": text(row[2]).zfill(5),
            "province": province,
            "district": district,
            "locality": compact_space(row[6]),
            "designatedDate": date_value(row[7]),
            "establishedDate": date_value(row[8]),
            "address": compact_space(row[9]),
        }

    care_types = defaultdict(dict)
    capacities = {}
    for row in workbook["입소인원"].iter_rows(min_row=2, values_only=True):
        code = text(row[0])
        care_code = text(row[1])
        if care_code not in DAY_CARE_CODES:
            continue
        care_types[code][care_code] = compact_space(row[2])
        capacities[code] = None if row[3] is None else int(row[3])

    staffing = {}
    for row in workbook["인력현황"].iter_rows(min_row=2, values_only=True):
        code = text(row[0])
        care_code = text(row[1])
        if care_code not in DAY_CARE_CODES:
            continue
        care_types[code][care_code] = compact_space(row[2])
        staffing[code] = {
            field: None if row[index] is None else float(row[index])
            for index, field in STAFF_FIELDS.items()
        }

    day_care_codes = sorted(set(capacities) | set(staffing))
    missing_general = [code for code in day_care_codes if code not in general]
    if missing_general:
        raise RuntimeError(f"일반현황에 없는 주야간보호 기관코드 {len(missing_general)}건")

    records = []
    for code in day_care_codes:
        record = dict(general[code])
        record.update({
            "careTypes": [{"code": care_code, "name": care_types[code][care_code]} for care_code in sorted(care_types[code])],
            "capacity": capacities.get(code),
            "capacityPublished": code in capacities,
            "staffing": staffing.get(code),
            "staffingPublished": code in staffing,
        })
        records.append(record)

    records.sort(key=lambda record: (record["province"], record["district"], record["name"], record["institutionCode"]))
    regions = defaultdict(set)
    for record in records:
        regions[record["province"]].add(record["district"])
    regions = {province: sorted(districts) for province, districts in sorted(regions.items())}

    evaluation_by_code = load_evaluation_codes()
    facility_codes = {record["institutionCode"] for record in records}
    evaluation_codes = set(evaluation_by_code)
    matched_codes = facility_codes & evaluation_codes
    payload = {
        "source": {
            "name": "국민건강보험공단_장기요양기관 시설별 현황",
            "url": "https://www.data.go.kr/data/15124763/fileData.do",
            "date": SOURCE_DATE,
            "updatedAt": SOURCE_UPDATED_AT,
            "scope": "B03·C03 주야간보호 일반현황·정원·인력",
            "limits": "정원·인력은 공개 기준일 자료이며 현재 운영·현원·실제 근무배치·품질을 보증하지 않음",
        },
        "stats": {
            "facilityCount": len(records),
            "capacityPublishedCount": len(capacities),
            "staffingPublishedCount": len(staffing),
            "zeroCapacityCount": sum(1 for value in capacities.values() if value == 0),
            "evaluationPublishedCount": len(evaluation_codes),
            "evaluationMatchedCount": len(matched_codes),
            "facilityWithoutPublishedEvaluationCount": len(facility_codes - evaluation_codes),
            "evaluationWithoutLatestFacilityCount": len(evaluation_codes - facility_codes),
        },
        "regions": regions,
        "records": records,
    }
    output = "/* SOFTM-national-facilities: 공단 2026-06-10 원문에서 자동 생성, 직접 수정 금지 (2026-08-28) */\n"
    output += "(() => {\n  globalThis.CARE_NATIONAL_FACILITIES = Object.freeze("
    output += json.dumps(payload, ensure_ascii=False, separators=(",", ":"))
    output += ");\n})();\n"
    OUTPUT_PATH.write_text(output, encoding="utf-8")
    print(json.dumps(payload["stats"], ensure_ascii=False, indent=2))
    print(f"생성 완료: {OUTPUT_PATH}")
finally:
    if temporary_path and temporary_path.exists():
        temporary_path.unlink()
# SOFTM-national-facility-sync 끝: 기관코드 결합 통계와 원문 한계를 함께 기록 (2026-08-28)
