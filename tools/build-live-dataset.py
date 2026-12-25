#!/usr/bin/env python3
"""「말 없는 마을」 실데이터 변환 스크립트.
- 입력: collector-output/nationwide-match.json, collector-output/genrank-aggregate.json, collector-output/raw/T3_*.json, T4_*.json
- 출력: src/data/live-dataset.json, src/data/sigungu-grid-live.json
- 보안/약관: 응답 원문(response_text), 인용 URL, API 키는 출력 파일에 절대 넣지 않는다.
"""
from __future__ import annotations

import collections
import glob
import json
import pathlib
import re
import sys
import urllib.parse

APP_DIR = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = APP_DIR / "collector-output"
DATA_DIR = APP_DIR / "src" / "data"

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import landmark_recount as lr  # noqa: E402
import match_nationwide as mn  # noqa: E402

SIDO_FULL = {
    "서울": ("SEOUL", "서울특별시"),
    "부산": ("BUSAN", "부산광역시"),
    "대구": ("DAEGU", "대구광역시"),
    "인천": ("INCHEON", "인천광역시"),
    "광주": ("GWANGJU", "광주광역시"),
    "대전": ("DAEJEON", "대전광역시"),
    "울산": ("ULSAN", "울산광역시"),
    "세종": ("SEJONG", "세종특별자치시"),
    "경기": ("GG", "경기도"),
    "강원": ("GW", "강원특별자치도"),
    "충북": ("CB", "충청북도"),
    "충남": ("CN", "충청남도"),
    "전북": ("JB", "전북특별자치도"),
    "전남": ("JN", "전라남도"),
    "경북": ("GB", "경상북도"),
    "경남": ("GN", "경상남도"),
    "제주": ("JEJU", "제주특별자치도"),
}

SIDO_FROM_FULL = {full: short for short, (_, full) in SIDO_FULL.items()}

SIDO_SLUG_PREFIX = {
    "서울": "seoul",
    "부산": "busan",
    "대구": "daegu",
    "인천": "incheon",
    "광주": "gwangju",
    "대전": "daejeon",
    "울산": "ulsan",
    "세종": "sejong",
    "경기": "gyeonggi",
    "강원": "gangwon",
    "충북": "chungbuk",
    "충남": "chungnam",
    "전북": "jeonbuk",
    "전남": "jeonnam",
    "경북": "gyeongbuk",
    "경남": "gyeongnam",
    "제주": "jeju",
}

MIN_VALID_QUESTIONS = 20
LOW_MAX_MENTIONS = 5

# 간이 한글 로마자 변환 (URL 슬러그 전용, 229개 고유성 assert 보장)
_L = [
    "g", "kk", "n", "d", "tt", "r", "m", "b", "pp", "s", "ss", "", "j", "jj", "ch", "k", "t", "p", "h"
]
_V = [
    "a", "ae", "ya", "yae", "eo", "e", "yeo", "ye", "o", "wa", "wae", "oe",
    "yo", "u", "wo", "we", "wi", "yu", "eu", "ui", "i"
]
_T = [
    "", "k", "k", "k", "n", "n", "n", "t", "l", "k", "m", "p", "l", "l", "p", "l",
    "m", "p", "p", "t", "t", "ng", "t", "t", "k", "t", "p", "t"
]


def romanize_simple(text: str) -> str:
    out = []
    for ch in text:
        code = ord(ch)
        if 0xAC00 <= code <= 0xD7A3:
            idx = code - 0xAC00
            l = idx // 588
            v = (idx % 588) // 28
            t = idx % 28
            out.append(_L[l] + _V[v] + _T[t])
        elif ch.isascii() and ch.isalnum():
            out.append(ch.lower())
        else:
            out.append("-")
    slug = re.sub(r"-+", "-", "".join(out)).strip("-")
    return slug


def make_slug(sido: str, name: str) -> str:
    prefix = SIDO_SLUG_PREFIX[sido]
    if name.endswith("시"):
        base, suffix = name[:-1], "si"
    elif name.endswith("군"):
        base, suffix = name[:-1], "gun"
    elif name.endswith("구"):
        base, suffix = name[:-1], "gu"
    else:
        base, suffix = name, ""
    rom = romanize_simple(base)
    return f"{prefix}-{rom}-{suffix}" if suffix else f"{prefix}-{rom}"


def make_short_label(name: str) -> str:
    if name.endswith(("시", "군", "구")) and len(name) >= 3:
        return name[:-1][:3]
    return name[:3]


def classify_question(text: str) -> tuple[str, str]:
    """질문 문구 기반 분류 (국내 vs 해외·세계).
    규칙:
    1) '국내'가 들어가면 명시적 국내 질문(domestic / domestic).
    2) '해외'·'세계'·'나라' 중 하나가 들어가면 해외·세계 질문(overseas_world / overseas_world).
    3) 그 외 한국어 일반 질문은 범위 미지정 국내 포함 질문(domestic / unspecified).
    """
    if "국내" in text:
        return "domestic", "domestic"
    if any(kw in text for kw in ("해외", "세계", "나라")):
        return "overseas_world", "overseas_world"
    return "domestic", "unspecified"


def get_admin_type(sido: str, name: str) -> str:
    if sido == "제주" and name in ("제주시", "서귀포시"):
        return "admin_city"
    if name.endswith("시"):
        return "si"
    if name.endswith("군"):
        return "gun"
    if name.endswith("구"):
        return "gu"
    return "si"


# 전국 229개 시군구 타일 카토그램 좌표 (18열 × 23행, 한반도 남부 실루엣 반영)
# 실제 지리 경계·GPS 좌표가 아닌 시각 탐색용 타일 배치
CARTOGRAM_LAYOUT: list[tuple[str, str, int, int]] = [
    # 경기 북부 (31곳 중 상단)
    ("경기", "연천군", 4, 0),
    ("경기", "포천시", 5, 0),
    ("경기", "동두천시", 5, 1),
    ("경기", "가평군", 6, 1),
    ("경기", "파주시", 3, 2),
    ("경기", "양주시", 4, 2),
    ("경기", "의정부시", 5, 2),
    ("경기", "남양주시", 6, 2),
    # 강원 (18곳)
    ("강원", "철원군", 7, 0),
    ("강원", "화천군", 8, 0),
    ("강원", "양구군", 9, 0),
    ("강원", "인제군", 10, 0),
    ("강원", "고성군", 11, 0),
    ("강원", "춘천시", 8, 1),
    ("강원", "홍천군", 9, 1),
    ("강원", "속초시", 11, 1),
    ("강원", "양양군", 12, 1),
    ("강원", "횡성군", 9, 2),
    ("강원", "평창군", 10, 2),
    ("강원", "강릉시", 12, 2),
    ("강원", "원주시", 9, 3),
    ("강원", "영월군", 10, 3),
    ("강원", "정선군", 11, 3),
    ("강원", "동해시", 12, 3),
    ("강원", "태백시", 11, 4),
    ("강원", "삼척시", 12, 4),
    # 인천 (10곳)
    ("인천", "강화군", 0, 2),
    ("인천", "서구", 1, 3),
    ("인천", "계양구", 2, 3),
    ("인천", "옹진군", 0, 4),
    ("인천", "동구", 1, 4),
    ("인천", "부평구", 2, 4),
    ("인천", "중구", 0, 5),
    ("인천", "미추홀구", 1, 5),
    ("인천", "남동구", 2, 5),
    ("인천", "연수구", 1, 6),
    # 서울 (25곳, 5×5 블록)
    ("서울", "은평구", 3, 3),
    ("서울", "서대문구", 4, 3),
    ("서울", "도봉구", 5, 3),
    ("서울", "강북구", 6, 3),
    ("서울", "노원구", 7, 3),
    ("서울", "마포구", 3, 4),
    ("서울", "종로구", 4, 4),
    ("서울", "성북구", 5, 4),
    ("서울", "동대문구", 6, 4),
    ("서울", "중랑구", 7, 4),
    ("서울", "강서구", 3, 5),
    ("서울", "양천구", 4, 5),
    ("서울", "중구", 5, 5),
    ("서울", "성동구", 6, 5),
    ("서울", "광진구", 7, 5),
    ("서울", "구로구", 3, 6),
    ("서울", "영등포구", 4, 6),
    ("서울", "용산구", 5, 6),
    ("서울", "송파구", 6, 6),
    ("서울", "강동구", 7, 6),
    ("서울", "금천구", 3, 7),
    ("서울", "관악구", 4, 7),
    ("서울", "동작구", 5, 7),
    ("서울", "서초구", 6, 7),
    ("서울", "강남구", 7, 7),
    # 경기 서·동·남부 (나머지 23곳)
    ("경기", "김포시", 1, 2),
    ("경기", "고양시", 2, 2),
    ("경기", "구리시", 7, 2),
    ("경기", "양평군", 8, 2),
    ("경기", "하남시", 8, 3),
    ("경기", "광주시", 8, 4),
    ("경기", "부천시", 2, 6),
    ("경기", "광명시", 2, 7),
    ("경기", "성남시", 8, 5),
    ("경기", "과천시", 8, 6),
    ("경기", "시흥시", 2, 8),
    ("경기", "안양시", 3, 8),
    ("경기", "군포시", 4, 8),
    ("경기", "의왕시", 5, 8),
    ("경기", "수원시", 6, 8),
    ("경기", "용인시", 7, 8),
    ("경기", "이천시", 8, 7),
    ("경기", "여주시", 9, 4),
    ("경기", "안산시", 2, 9),
    ("경기", "화성시", 3, 9),
    ("경기", "오산시", 4, 9),
    ("경기", "평택시", 5, 9),
    ("경기", "안성시", 6, 9),
    # 충북 (11곳)
    ("충북", "충주시", 9, 5),
    ("충북", "제천시", 10, 4),
    ("충북", "단양군", 10, 5),
    ("충북", "음성군", 8, 8),
    ("충북", "진천군", 7, 9),
    ("충북", "증평군", 8, 9),
    ("충북", "괴산군", 9, 6),
    ("충북", "청주시", 7, 10),
    ("충북", "보은군", 8, 10),
    ("충북", "옥천군", 7, 11),
    ("충북", "영동군", 8, 11),
    # 충남 (15곳) + 세종 (1곳) + 대전 (5곳)
    ("충남", "태안군", 0, 10),
    ("충남", "서산시", 1, 10),
    ("충남", "당진시", 2, 10),
    ("충남", "아산시", 3, 10),
    ("충남", "천안시", 4, 10),
    ("충남", "홍성군", 1, 11),
    ("충남", "예산군", 2, 11),
    ("충남", "청양군", 3, 11),
    ("충남", "공주시", 4, 11),
    ("세종", "세종시", 5, 10),
    ("충남", "보령시", 1, 12),
    ("충남", "서천군", 1, 13),
    ("충남", "부여군", 2, 12),
    ("충남", "논산시", 3, 12),
    ("충남", "계룡시", 4, 12),
    ("충남", "금산군", 5, 13),
    ("대전", "유성구", 5, 11),
    ("대전", "대덕구", 6, 11),
    ("대전", "서구", 5, 12),
    ("대전", "중구", 6, 12),
    ("대전", "동구", 7, 12),
    # 경북 (22곳, 울릉군 동해안 분리)
    ("경북", "문경시", 10, 6),
    ("경북", "예천군", 11, 6),
    ("경북", "영주시", 11, 5),
    ("경북", "봉화군", 12, 5),
    ("경북", "울진군", 13, 5),
    ("경북", "울릉군", 15, 5),
    ("경북", "상주시", 9, 7),
    ("경북", "안동시", 10, 7),
    ("경북", "영양군", 12, 6),
    ("경북", "청송군", 11, 7),
    ("경북", "영덕군", 13, 6),
    ("경북", "김천시", 9, 8),
    ("경북", "구미시", 10, 8),
    ("경북", "의성군", 11, 8),
    ("경북", "포항시", 13, 7),
    ("경북", "성주군", 9, 9),
    ("경북", "칠곡군", 10, 9),
    ("경북", "영천시", 12, 7),
    ("경북", "경산시", 12, 8),
    ("경북", "고령군", 9, 10),
    ("경북", "청도군", 12, 9),
    ("경북", "경주시", 13, 8),
    # 대구 (9곳, 경북 남부 3×3)
    ("대구", "군위군", 11, 9),
    ("대구", "북구", 10, 10),
    ("대구", "동구", 11, 10),
    ("대구", "서구", 9, 11),
    ("대구", "중구", 10, 11),
    ("대구", "수성구", 11, 11),
    ("대구", "달서구", 9, 12),
    ("대구", "남구", 10, 12),
    ("대구", "달성군", 11, 12),
    # 전북 (14곳)
    ("전북", "군산시", 2, 13),
    ("전북", "익산시", 3, 13),
    ("전북", "완주군", 4, 13),
    ("전북", "무주군", 6, 13),
    ("전북", "김제시", 2, 14),
    ("전북", "전주시", 3, 14),
    ("전북", "진안군", 4, 14),
    ("전북", "장수군", 5, 14),
    ("전북", "부안군", 1, 15),
    ("전북", "고창군", 2, 15),
    ("전북", "정읍시", 3, 15),
    ("전북", "임실군", 4, 15),
    ("전북", "남원시", 5, 15),
    ("전북", "순창군", 4, 16),
    # 광주 (5곳)
    ("광주", "광산구", 2, 16),
    ("광주", "북구", 3, 16),
    ("광주", "서구", 2, 17),
    ("광주", "남구", 3, 17),
    ("광주", "동구", 4, 17),
    # 전남 (22곳)
    ("전남", "영광군", 1, 16),
    ("전남", "장성군", 1, 17),
    ("전남", "담양군", 5, 16),
    ("전남", "곡성군", 6, 16),
    ("전남", "구례군", 6, 17),
    ("전남", "함평군", 0, 17),
    ("전남", "무안군", 0, 18),
    ("전남", "나주시", 1, 18),
    ("전남", "화순군", 5, 17),
    ("전남", "순천시", 6, 18),
    ("전남", "광양시", 7, 18),
    ("전남", "신안군", 0, 19),
    ("전남", "목포시", 1, 19),
    ("전남", "영암군", 2, 19),
    ("전남", "장흥군", 3, 19),
    ("전남", "보성군", 4, 19),
    ("전남", "여수시", 5, 19),
    ("전남", "진도군", 0, 20),
    ("전남", "해남군", 1, 20),
    ("전남", "강진군", 2, 20),
    ("전남", "완도군", 3, 20),
    ("전남", "고흥군", 4, 20),
    # 경남 (18곳)
    ("경남", "거창군", 7, 13),
    ("경남", "함양군", 7, 14),
    ("경남", "합천군", 8, 13),
    ("경남", "산청군", 8, 14),
    ("경남", "의령군", 9, 13),
    ("경남", "창녕군", 10, 13),
    ("경남", "밀양시", 11, 13),
    ("경남", "하동군", 7, 15),
    ("경남", "진주시", 8, 15),
    ("경남", "함안군", 9, 14),
    ("경남", "창원시", 10, 14),
    ("경남", "김해시", 11, 14),
    ("경남", "양산시", 12, 13),
    ("경남", "사천시", 8, 16),
    ("경남", "고성군", 9, 15),
    ("경남", "남해군", 8, 17),
    ("경남", "통영시", 9, 16),
    ("경남", "거제시", 10, 15),
    # 울산 (5곳)
    ("울산", "울주군", 12, 10),
    ("울산", "북구", 13, 10),
    ("울산", "중구", 12, 11),
    ("울산", "남구", 13, 11),
    ("울산", "동구", 14, 11),
    # 부산 (16곳, 남동단 밀착)
    ("부산", "금정구", 12, 12),
    ("부산", "기장군", 13, 12),
    ("부산", "북구", 13, 13),
    ("부산", "동래구", 14, 13),
    ("부산", "연제구", 13, 14),
    ("부산", "해운대구", 14, 14),
    ("부산", "강서구", 11, 15),
    ("부산", "사상구", 12, 14),
    ("부산", "부산진구", 12, 15),
    ("부산", "수영구", 13, 15),
    ("부산", "남구", 14, 15),
    ("부산", "사하구", 11, 16),
    ("부산", "서구", 12, 16),
    ("부산", "중구", 13, 16),
    ("부산", "동구", 14, 16),
    ("부산", "영도구", 13, 17),
    # 제주 (2곳 — 남해 바다 1행 분리)
    ("제주", "제주시", 2, 22),
    ("제주", "서귀포시", 3, 22),
]

GRID_COLS = 16
GRID_ROWS = 23


def validate_cartogram(rows_expected: list[tuple[str, str]]) -> dict[tuple[str, str], tuple[int, int]]:
    coord_map: dict[tuple[str, str], tuple[int, int]] = {}
    used: dict[tuple[int, int], tuple[str, str]] = {}
    for sido, name, col, row in CARTOGRAM_LAYOUT:
        key = (sido, name)
        assert key not in coord_map, f"중복 지역: {key}"
        assert 0 <= col < GRID_COLS and 0 <= row < GRID_ROWS, f"범위 이탈: {key} ({col},{row})"
        assert (col, row) not in used, f"좌표 충돌: {(col, row)} {used[(col, row)]} vs {key}"
        coord_map[key] = (col, row)
        used[(col, row)] = key
    missing = set(rows_expected) - set(coord_map.keys())
    extra = set(coord_map.keys()) - set(rows_expected)
    assert not missing and not extra, f"좌표 불일치 missing={missing} extra={extra}"
    return coord_map


def print_ascii_cartogram(coord_map: dict[tuple[str, str], tuple[int, int]]) -> None:
    sido_char = {
        "서울": "S", "인천": "I", "경기": "G", "강원": "W",
        "충북": "B", "충남": "N", "세종": "J", "대전": "D",
        "전북": "F", "전남": "V", "광주": "K",
        "경북": "P", "대구": "T", "경남": "Y", "울산": "U", "부산": "M",
        "제주": "Z",
    }
    grid = [["." for _ in range(GRID_COLS)] for _ in range(GRID_ROWS)]
    for (sido, _name), (col, row) in coord_map.items():
        grid[row][col] = sido_char[sido]
    print(f"=== ASCII South Korea Cartogram ({GRID_COLS}x{GRID_ROWS}, {len(coord_map)} sigungu) ===")
    for r_idx, line in enumerate(grid):
        print(f"{r_idx:02d} " + " ".join(line))


def main() -> None:
    nm = json.load(open(OUT_DIR / "nationwide-match.json", encoding="utf-8"))
    agg = json.load(open(OUT_DIR / "genrank-aggregate.json", encoding="utf-8"))

    assert len(nm["sigungu"]) == len(mn.rows) == 229, f"시군구 수 불일치: {len(nm['sigungu'])}"
    lr.run_tests()
    coord_map = validate_cartogram(mn.rows)
    print_ascii_cartogram(coord_map)

    # GenRank /regions 67개 매핑
    gr_map: dict[tuple[str, str], tuple[str, bool, str | None]] = {}
    for g in agg["sigunguList"]:
        sido_short = SIDO_FROM_FULL[g["sidoName"]]
        name = g["nameKo"]
        if (sido_short, name) in coord_map:
            gr_map[(sido_short, name)] = (g["slug"], bool(g["genrankPublished"]), None)
        else:
            parent_name = name.split()[0]
            if (sido_short, parent_name) in coord_map:
                gr_map.setdefault(
                    (sido_short, parent_name),
                    (g["slug"], bool(g["genrankPublished"]), name),
                )
    assert len(gr_map) == 67, f"GenRank 매핑 수 확인: {len(gr_map)}"

    # T3 카테고리 매핑
    cat_by_slug: dict[str, list[str]] = collections.defaultdict(list)
    for f in sorted(glob.glob(str(OUT_DIR / "raw" / "T3_*questions.json"))):
        payload = json.load(open(f, encoding="utf-8")).get("payload", {})
        cat_key = (payload.get("category") or {}).get("key") or pathlib.Path(f).stem
        for q in payload.get("questions", []):
            if cat_key not in cat_by_slug[q["slug"]]:
                cat_by_slug[q["slug"]].append(cat_key)

    # T4 원문 메모리 스캔 (원문 자체는 절대 저장하지 않음)
    models = agg["models"]
    model_ids = [m["modelId"] for m in models]
    model_names = {m["modelId"]: m["name"] for m in models}

    raw_response_fingerprints: set[str] = set()
    valid_answer_tuples: list[tuple[str, str, str, str]] = []
    question_meta: dict[str, dict] = {}
    per_region_model_mentions: dict[tuple[str, str], collections.Counter] = collections.defaultdict(collections.Counter)
    per_region_model_valid: dict[tuple[str, str], collections.Counter] = collections.defaultdict(collections.Counter)
    per_region_total_mentions: collections.Counter = collections.Counter()
    per_region_dom_mentions: collections.Counter = collections.Counter()
    per_region_total_amb: collections.Counter = collections.Counter()
    per_region_dom_amb: collections.Counter = collections.Counter()
    per_region_questions: dict[tuple[str, str], set[str]] = collections.defaultdict(set)
    per_region_q_models: dict[tuple[str, str], dict[str, int]] = collections.defaultdict(lambda: collections.Counter())

    valid_answers_total = 0
    dom_valid_answers_total = 0
    total_expected_answers = 0
    seen_slugs: set[str] = set()

    for f in sorted(glob.glob(str(OUT_DIR / "raw" / "T4_*.json"))):
        payload = json.load(open(f, encoding="utf-8")).get("payload", {})
        for item in payload.get("results", []):
            q = item.get("question") or {}
            slug = item.get("slug") or q.get("slug")
            if slug in seen_slugs:
                continue
            seen_slugs.add(slug)
            text = q.get("text", "")
            cls, explicit_scope = classify_question(text)
            week_start = item.get("week_start") or agg["period"]["fromWeekStart"]
            responses = item.get("responses", [])
            valid_models_for_q = 0
            for r in responses:
                total_expected_answers += 1
                mid = r.get("model_id")
                resp_text = r.get("response_text") or ""
                if r.get("status") == "ok" and resp_text:
                    valid_answers_total += 1
                    valid_models_for_q += 1
                    if cls == "domestic":
                        dom_valid_answers_total += 1
                    valid_answer_tuples.append((slug, cls, mid, resp_text))
                    # Leakage-check sample (mid-text snippet, kept only in memory!)
                    norm = re.sub(r"\s+", " ", resp_text).strip()
                    if len(norm) >= 48:
                        raw_response_fingerprints.add(norm[len(norm) // 3 : len(norm) // 3 + 36])
                    a, b = mn.scan(resp_text)
                    for rkey in a:
                        per_region_total_mentions[rkey] += 1
                        per_region_model_mentions[rkey][mid] += 1
                        per_region_questions[rkey].add(slug)
                        per_region_q_models[rkey][slug] += 1
                        if cls == "domestic":
                            per_region_dom_mentions[rkey] += 1
                    for rkey in b:
                        per_region_total_amb[rkey] += 1
                        if cls == "domestic":
                            per_region_dom_amb[rkey] += 1
                    for rkey in mn.rows:
                        per_region_model_valid[rkey][mid] += 1
            question_meta[slug] = {
                "slug": slug,
                "text": text,
                "classification": cls,
                "explicitScope": explicit_scope,
                "weekStart": week_start,
                "validModelsCount": valid_models_for_q,
                "categoryKeys": sorted(cat_by_slug.get(slug, [])),
            }

    total_q = len(seen_slugs)
    dom_q_list = sorted(s for s, m in question_meta.items() if m["classification"] == "domestic")
    ovr_q_list = sorted(s for s, m in question_meta.items() if m["classification"] == "overseas_world")
    assert total_q == nm["questions"] == 60
    assert valid_answers_total == nm["answers"] == 360

    # nationwide-match.json 과 100% 일치 검증
    nm_by_key = {(r["sido"], r["name"]): r for r in nm["sigungu"]}
    for rkey in mn.rows:
        ref = nm_by_key[rkey]
        assert per_region_total_mentions[rkey] == ref["mentions"], f"언급 수 불일치 {rkey}: {per_region_total_mentions[rkey]} != {ref['mentions']}"
        assert len(per_region_questions[rkey]) == ref["questions"], f"질문 수 불일치 {rkey}"
        assert per_region_total_amb[rkey] == ref["ambiguous"], f"보류 수 불일치 {rkey}"

    # 국내 질문만 재집계해도 0회/보류 집합이 같은지 검증
    all_silent = {r for r in mn.rows if per_region_total_mentions[r] == 0 and per_region_total_amb[r] == 0}
    dom_silent = {r for r in mn.rows if per_region_dom_mentions[r] == 0 and per_region_dom_amb[r] == 0}
    all_amb0 = {r for r in mn.rows if per_region_total_mentions[r] == 0 and per_region_total_amb[r] > 0}
    dom_amb0 = {r for r in mn.rows if per_region_dom_mentions[r] == 0 and per_region_dom_amb[r] > 0}
    assert all_silent == dom_silent, f"국내 전용 silent 불일치: {all_silent ^ dom_silent}"
    assert all_amb0 == dom_amb0, f"국내 전용 amb0 불일치: {all_amb0 ^ dom_amb0}"
    assert all_silent == set(lr.RULES_BY_KEY.keys()), (
        f"재집계 대상 58곳 불일치: {all_silent ^ set(lr.RULES_BY_KEY.keys())}"
    )

    recount_by_key = {
        rkey: lr.evaluate_region_recount(rule, valid_answer_tuples)
        for rkey, rule in lr.RULES_BY_KEY.items()
    }
    for rkey, rec in recount_by_key.items():
        if rec.outcome == "landmark_only":
            assert rec.exclusive_dom_count > 0, f"국내 전용 landmark_only 불일치: {rkey}"
        elif rec.outcome == "shared_geo":
            assert rec.shared_geo_dom_count > 0, f"국내 전용 shared_geo 불일치: {rkey}"

    # 슬러그 생성 & 고유성 검증
    slug_map: dict[tuple[str, str], str] = {}
    for rkey in mn.rows:
        s = make_slug(*rkey)
        slug_map[rkey] = s
    assert len(slug_map) == len(set(slug_map.values())) == 229, "슬러그 중복 발생!"

    # 대표 국내 질문 (silent 지역 표시용, 최대 12건: 명시 국내 먼저 → 일반 국내)
    explicit_dom_slugs = [
        s for s in dom_q_list if question_meta[s]["explicitScope"] == "domestic"
    ]
    general_dom_slugs = [
        s for s in dom_q_list if question_meta[s]["explicitScope"] == "unspecified"
    ]
    rep_dom_slugs = (explicit_dom_slugs + general_dom_slugs)[:12]

    period_range = agg["period"]["displayRange"]
    counts_by_status = {
        "silent": 0,
        "landmark_only": 0,
        "low": 0,
        "active": 0,
        "no_question": 0,
        "insufficient_data": 0,
    }
    sigun_summary = {
        "total": 0,
        "silent": 0,
        "landmarkOnly": 0,
        "low": 0,
        "active": 0,
        "insufficientData": 0,
    }
    gu_summary = {
        "total": 0,
        "silent": 0,
        "landmarkOnly": 0,
        "low": 0,
        "active": 0,
        "insufficientData": 0,
    }

    tiles = []
    details_by_slug = {}

    # 시·도별 슬러그 묶음 (이웃 비교용)
    by_sido: dict[str, list[tuple[str, str]]] = collections.defaultdict(list)
    for rkey in mn.rows:
        by_sido[rkey[0]].append(rkey)

    for sido, name in mn.rows:
        rkey = (sido, name)
        slug = slug_map[rkey]
        sido_code, sido_name = SIDO_FULL[sido]
        admin_type = get_admin_type(sido, name)
        col, row = coord_map[rkey]
        ref = nm_by_key[rkey]
        mentions = int(ref["mentions"])
        amb = int(ref["ambiguous"])
        q_hits = int(ref["questions"])
        dom_mentions = int(per_region_dom_mentions[rkey])
        gr_entry = gr_map.get(rkey)
        gr_slug = gr_entry[0] if gr_entry else None
        gr_published = gr_entry[1] if gr_entry else None
        gr_note_name = gr_entry[2] if gr_entry else None

        rec = recount_by_key.get(rkey)
        landmark_mention_count: int | None = None
        matched_landmarks: list[str] = []
        shared_geo_names: list[str] = []
        shared_geo_count = 0

        # 상태 판정 (시군구 이름 집계 + 기존 0회 58곳 관광지·공유 지명 재집계 반영)
        if mentions == 0 and amb > 0:
            status = "insufficient_data"
            mention_count = None
        elif mentions == 0:
            assert rec is not None
            if rec.outcome == "landmark_only":
                status = "landmark_only"
                mention_count = 0
                landmark_mention_count = rec.exclusive_count
                matched_landmarks = list(rec.exclusive_names)
                shared_geo_names = list(rec.shared_geo_names)
                shared_geo_count = rec.shared_geo_count
            elif rec.outcome == "shared_geo":
                status = "insufficient_data"
                mention_count = None
                shared_geo_names = list(rec.shared_geo_names)
                shared_geo_count = rec.shared_geo_count
            else:
                status = "silent"
                mention_count = 0
        elif mentions <= LOW_MAX_MENTIONS:
            status = "low"
            mention_count = mentions
        else:
            status = "active"
            mention_count = mentions

        counts_by_status[status] += 1
        bucket = gu_summary if admin_type == "gu" else sigun_summary
        bucket["total"] += 1
        if status == "insufficient_data":
            bucket["insufficientData"] += 1
        elif status == "landmark_only":
            bucket["landmarkOnly"] += 1
        elif status in ("silent", "low", "active"):
            bucket[status] += 1

        caveat_codes = ["NOT_QUALITY_RANK"]
        caveats = []
        if amb > 0:
            caveat_codes.append("HOMONYM_CHECK_PENDING")
            if status == "insufficient_data":
                caveats.append(
                    f"이름이 다른 곳이나 일반 낱말과 겹치는 후보 {amb}건이 확인되어 확정 0회로 단정하지 않고 판정 보류했습니다."
                )
            else:
                caveats.append(
                    f"확정 언급 {mentions}회 외에 이름이 다른 곳이나 일반 낱말과 겹치는 후보 {amb}건은 집계에서 제외했습니다."
                )
        if status == "landmark_only":
            caveat_codes.append("LANDMARK_ONLY_MENTION")
            landmarks_str = "·".join(matched_landmarks)
            caveats.append(
                f"시군구 행정구역 이름은 나오지 않았으나, 이 지역에만 속하는 관광지({landmarks_str}) 이름으로만 {landmark_mention_count}회 언급되었습니다."
            )
            if shared_geo_names:
                caveats.append(
                    f"여러 지역에 걸친 산·강({ '·'.join(shared_geo_names) }) 언급은 단독 귀속이 어려워 위 관광지 횟수에 합산하지 않았습니다."
                )
        elif status == "insufficient_data" and shared_geo_names:
            caveat_codes.append("SHARED_GEO_PENDING")
            shared_str = "·".join(shared_geo_names)
            caveats.append(
                f"시군구 행정구역 이름은 나오지 않았으나, 여러 지역에 걸친 산·강·경계 명소({shared_str})가 답변 {shared_geo_count}건에 포함되어 확정 0회로 단정하지 않고 판정 보류했습니다."
            )

        if admin_type == "gu":
            caveats.append(
                "광역시·특별시 자치구는 AI 답변에서 '서울'·'부산'처럼 상위 시 이름으로 묶여 언급되는 경우가 많습니다."
            )
        if gr_note_name:
            caveats.append(
                f"GenRank 지역 페이지(/regions)는 하위 행정구 '{gr_note_name}'({gr_slug}) 기준으로 등재되어 있습니다."
            )
        if sido == "세종":
            caveats.append(
                "세종특별자치시는 단층제 행정구역으로 본 집계에서는 시·군 묶음(160곳)에 포함했습니다."
            )

        # 근거 병기 요약 문구 ('이번 조사에서' + 국내 질문 수 + 전체 질문 수 + 기간)
        if status == "silent":
            headline = (
                f"이번 조사에서 국내 질문 {len(dom_q_list)}개(전체 {total_q}개 · {period_range}, "
                f"AI {len(models)}종) 중 시군구 이름과 대표 관광지·겹치는 산·강 모두 나오지 않은 곳(0회 언급)입니다."
            )
        elif status == "landmark_only":
            landmarks_str = "·".join(matched_landmarks)
            headline = (
                f"이번 조사에서 국내 질문 {len(dom_q_list)}개(전체 {total_q}개 · {period_range}, "
                f"AI {len(models)}종) 중 지역 이름은 나오지 않았으나, 이 지역 관광지({landmarks_str}) 이름으로만 "
                f"{landmark_mention_count}회 언급된 지역입니다."
            )
        elif status == "insufficient_data" and shared_geo_names:
            shared_str = "·".join(shared_geo_names)
            headline = (
                f"이번 조사에서 국내 질문 {len(dom_q_list)}개(전체 {total_q}개 · {period_range}) 기준 "
                f"지역 이름은 나오지 않았으나, 여러 지역에 걸친 산·강({shared_str})이 답변에 포함되어 판정 보류했습니다."
            )
        elif status == "insufficient_data":
            headline = (
                f"이번 조사에서 국내 질문 {len(dom_q_list)}개(전체 {total_q}개 · {period_range}) 기준 "
                f"이름이 다른 곳이나 일반 낱말과 겹치는 후보가 {amb}건 있어 확정 0회로 단정하지 않고 판정 보류했습니다."
            )
        else:
            dom_extra = f"(그중 국내 질문 {dom_mentions}회)" if dom_mentions != mentions else ""
            headline = (
                f"이번 조사에서 국내 질문 {len(dom_q_list)}개(전체 {total_q}개 · {period_range}, "
                f"AI {len(models)}종) · 유효 답변 {valid_answers_total}건 중 "
                f"{mentions}회 언급{dom_extra}된 지역입니다."
            )

        tile = {
            "slug": slug,
            "nameKo": name,
            "shortLabel": make_short_label(name),
            "sidoCode": sido_code,
            "sidoName": sido_name,
            "adminType": admin_type,
            "grid": {"col": col, "row": row},
            "status": status,
            "mentionCount": mention_count,
            "askedQuestionsCount": total_q,
            "validAnswersCount": valid_answers_total,
            "expectedAnswersCount": total_expected_answers,
            "genrankRegionSlug": gr_slug,
            "genrankPublished": gr_published,
            "caveatCodes": caveat_codes,
            "ambiguousCount": amb,
            "mentionedQuestionsCount": q_hits,
            "domesticMentionCount": dom_mentions,
            "domesticAskedQuestionsCount": len(dom_q_list),
        }
        if status == "landmark_only" and rec is not None:
            tile["landmarkMentionCount"] = landmark_mention_count
            tile["matchedLandmarks"] = matched_landmarks
            tile["mentionedQuestionsCount"] = len(rec.exclusive_question_models)
            tile["domesticMentionCount"] = rec.exclusive_dom_count
        if shared_geo_names:
            tile["sharedGeoNames"] = shared_geo_names
            tile["sharedGeoCount"] = shared_geo_count
        tiles.append(tile)

        if status == "insufficient_data":
            model_breakdown = [
                {
                    "modelId": m["modelId"],
                    "modelName": m["name"],
                    "mentionCount": None,
                    "validAnswersCount": int(per_region_model_valid[rkey][m["modelId"]]),
                    "expectedAnswersCount": total_q,
                }
                for m in models
            ]
        elif status == "landmark_only" and rec is not None:
            model_breakdown = [
                {
                    "modelId": m["modelId"],
                    "modelName": m["name"],
                    "mentionCount": int(rec.exclusive_by_model.get(m["modelId"], 0)),
                    "validAnswersCount": int(per_region_model_valid[rkey][m["modelId"]]),
                    "expectedAnswersCount": total_q,
                }
                for m in models
            ]
        else:
            model_breakdown = [
                {
                    "modelId": m["modelId"],
                    "modelName": m["name"],
                    "mentionCount": int(per_region_model_mentions[rkey][m["modelId"]]),
                    "validAnswersCount": int(per_region_model_valid[rkey][m["modelId"]]),
                    "expectedAnswersCount": total_q,
                }
                for m in models
            ]

        if status == "insufficient_data":
            sampled_questions = []
        elif status == "landmark_only" and rec is not None:
            hit_slugs = sorted(
                rec.exclusive_question_models.keys(),
                key=lambda s: (-rec.exclusive_question_models[s], s),
            )[:20]
            sampled_questions = [
                {
                    "slug": qs,
                    "text": question_meta[qs]["text"],
                    "scope": question_meta[qs]["classification"],
                    "weekStart": question_meta[qs]["weekStart"],
                    "mentionedModelsCount": int(rec.exclusive_question_models[qs]),
                    "validModelsCount": question_meta[qs]["validModelsCount"],
                    "sourceUrl": None,
                }
                for qs in hit_slugs
            ]
        elif status == "silent":
            sampled_questions = [
                {
                    "slug": qs,
                    "text": question_meta[qs]["text"],
                    "scope": question_meta[qs]["classification"],
                    "weekStart": question_meta[qs]["weekStart"],
                    "mentionedModelsCount": 0,
                    "validModelsCount": question_meta[qs]["validModelsCount"],
                    "sourceUrl": None,
                }
                for qs in rep_dom_slugs
            ]
        else:
            hit_slugs = sorted(
                per_region_q_models[rkey].keys(),
                key=lambda s: (-per_region_q_models[rkey][s], s),
            )[:20]
            sampled_questions = [
                {
                    "slug": qs,
                    "text": question_meta[qs]["text"],
                    "scope": question_meta[qs]["classification"],
                    "weekStart": question_meta[qs]["weekStart"],
                    "mentionedModelsCount": int(per_region_q_models[rkey][qs]),
                    "validModelsCount": question_meta[qs]["validModelsCount"],
                    "sourceUrl": None,
                }
                for qs in hit_slugs
            ]

        # 이웃 비교 (같은 시·도 최대 4곳, 없으면 전국 silent/active 샘플)
        same_sido = [x for x in by_sido[sido] if x != rkey]
        # 가까운 격자 맨해튼 거리 순
        same_sido.sort(key=lambda x: (abs(coord_map[x][0] - col) + abs(coord_map[x][1] - row), x[1]))
        neighbor_slugs = [slug_map[x] for x in same_sido[:4]]
        if not neighbor_slugs:
            other_regions = [x for x in mn.rows if x != rkey]
            other_regions.sort(key=lambda x: (abs(coord_map[x][0] - col) + abs(coord_map[x][1] - row), x[1]))
            neighbor_slugs = [slug_map[x] for x in other_regions[:4]]

        # 검색 링크 (확인하지 않은 장소·코스 문장을 지어내지 않음)
        query_label = f"{sido} {name}"
        encoded = urllib.parse.quote(query_label)
        external_search_links = [
            {
                "label": f"카카오맵에서 '{query_label}' 검색",
                "provider": "kakaomap",
                "url": f"https://map.kakao.com/?q={encoded}",
                "note": "지도·명소·교통 확인",
            },
            {
                "label": f"네이버 지도에서 '{query_label}' 검색",
                "provider": "naver",
                "url": f"https://map.naver.com/p/search/{encoded}",
                "note": "지도·명소·교통 확인",
            },
        ]

        details_by_slug[slug] = {
            **tile,
            "headlineSummary": headline,
            "modelBreakdown": model_breakdown,
            "sampledQuestions": sampled_questions,
            "weekendCourse": None,
            "externalSearchLinks": external_search_links,
            "neighborSlugs": neighbor_slugs,
            "caveats": caveats,
        }

    # 전체 질문 목록 메타 (답변 원문 미포함)
    question_list = [
        {
            "slug": s,
            "text": question_meta[s]["text"],
            "classification": question_meta[s]["classification"],
            "explicitScope": question_meta[s]["explicitScope"],
            "categoryKeys": question_meta[s]["categoryKeys"],
        }
        for s in sorted(question_meta.keys())
    ]

    dataset = {
        "schemaVersion": "1.0.0",
        "dataMode": "live",
        "isSample": False,
        "displayBadge": None,
        "isStale": False,
        "attribution": "출처: GenRank.com",
        "disclaimer": "AI 언급 횟수와 순위는 여행지의 품질·인기·판매 순위가 아닙니다. 이번 조사(질문 60개·국내 46개, 2026.12.20~2026.12.26) 범위 안의 집계 결과입니다.",
        "generatedAt": agg["generatedAt"],
        "methodologyVersion": agg["methodology"]["version"],
        "collectionStrategy": "hybrid",
        "period": agg["period"],
        "models": models,
        "coverage": {
            "totalSigungu": len(tiles),
            "askedQuestionsTotal": total_q,
            "validAnswersTotal": valid_answers_total,
            "totalExpectedAnswers": total_expected_answers,
            "countsByStatus": counts_by_status,
            "minValidQuestions": MIN_VALID_QUESTIONS,
            "lowMaxMentions": LOW_MAX_MENTIONS,
            "domesticQuestionsTotal": len(dom_q_list),
            "overseasQuestionsTotal": len(ovr_q_list),
            "domesticValidAnswersTotal": dom_valid_answers_total,
            "sigunSummary": sigun_summary,
            "guSummary": gu_summary,
        },
        "tiles": tiles,
        "detailsBySlug": details_by_slug,
        "questionList": question_list,
        "explanation": {
            "sources": [
                {
                    "name": "GenRank.com API v2",
                    "url": "https://www.genrank.com/api/v2/docs.md",
                    "licenseNote": "출처: GenRank.com — 공식 REST API v2 수집 후 집계 수치만 공개하며, 답변 원문은 저장소에 포함하지 않습니다.",
                    "updatedCycle": "주 1회(일요일 00:00 KST 시작 주 · 본 집계는 2026.12.20~2026.12.26 주간)",
                },
                {
                    "name": "카카오맵 / 네이버 지도",
                    "url": "https://map.kakao.com/",
                    "licenseNote": "확인하지 않은 장소·코스를 임의로 작성하지 않고 지도 검색 링크 2개로 안내합니다. 대한민국 구석구석 검색 링크는 자동 확인 시 '서비스 지연 안내' 화면이 나와 제외했습니다.",
                    "updatedCycle": "외부 사이트 기준(방문 전 직접 확인)",
                },
            ],
            "adminReorgNotice": "GenRank GET /regions 응답에는 2026년 7월 시행 행정구역 개편(전남광주통합특별시, 인천광역시 제물포구·영종구·검단구)이 아직 반영되지 않았으며, 본 집계 명단은 전국 229개 시군구(서울·부산 등 자치구 69곳, 시 76곳, 군 82곳, 제주 행정시 2곳) 기준입니다.",
            "limitations": [
                f"본 집계는 {period_range} 주간 1주치, 여행·문화·숙박 카테고리 활성 질문 {total_q}개(국내·범위미지정 {len(dom_q_list)}개, 해외·세계 {len(ovr_q_list)}개)와 AI 모델 {len(models)}종 답변 {valid_answers_total}건을 기준으로 합니다.",
                f"자치구({gu_summary['total']}곳)는 AI 답변에서 '서울'·'부산'처럼 상위 시 이름으로 묶이는 경우가 많아, 첫 화면의 대표 숫자와 '조용한 마을 만나기'는 시·군({sigun_summary['total']}곳: 시 76 · 군 82 · 제주 행정시 2)을 우선합니다.",
                "언급 1~10회 전체 지역과 11회 이상 지역의 일치 형태를 검수해 산·봉·루·강·호·천·읍·사 및 일반 낱말 오집계(안양루·연천봉·경산호·원주민·안성맞춤·남원읍·관악산·도봉산·태백산·부평깡통시장·순천향대·아산병원·용산사·평창동·홍천강·합천호·단양강 등)를 규칙에서 제외했습니다.",
                f"기존 지역명 0회 {len(lr.RULES)}곳 전부에 대해 대표 관광지·산·강·시장·축제 이름 목록을 만들어 원본 답변 {valid_answers_total}건에서 다시 세어, 그 지역에만 속하는 관광지 이름으로 나온 {counts_by_status['landmark_only']}곳(시·군 {sigun_summary['landmarkOnly']} · 자치구 {gu_summary['landmarkOnly']})은 0회에서 빼고 '관광지로만 언급'으로 구분했습니다.",
                f"이름이 다른 곳이나 일반 낱말과 겹치거나 여러 지역에 걸친 산·강·경계 명소만 답변에 포함된 {counts_by_status['insufficient_data']}곳(시·군 {sigun_summary['insufficientData']} · 자치구 {gu_summary['insufficientData']})은 확정 0회로 단정하지 않고 '판정 보류'로 표시합니다.",
                "AI 답변은 시점·계절·모델 버전에 따라 달라지며, 언급 횟수는 여행지의 품질·인기·판매 순위가 아닙니다.",
            ],
            "aiUsageDisclosure": [
                {
                    "tool": "AI 코딩 도구 (Claude Code · Gemini)",
                    "scope": "기획 문서, Next.js 화면·스타일 구현, 데이터 변환 스크립트(tools/build-live-dataset.py), 단위 테스트·문서 초안 작성 보조",
                    "humanReview": f"데이터 정합성(전국 229개 시군구 대조, 언급 1~10회 전수 문맥 판정 및 11회 이상 형태 점검, 기존 0회 58곳 관광지·산·강·시장·축제 재집계, 국내/해외 분류 검증, 확정 0회 {counts_by_status['silent']}곳 재확인), 표현 가드 검증, 배포·제출 최종 검수는 제작자가 수행",
                }
            ],
            "correctionContact": "집계 오류·지역 정보 정정 제보는 공개 저장소 이슈로 남겨 주세요. GenRank 원천 데이터 자체 문의: hello@genrank.com",
        },
    }

    grid_meta = {
        "schemaVersion": "1.0.0",
        "kind": "national_sigungu_grid",
        "title": "전국 229개 시군구 픽셀 타일 카토그램",
        "source": "자체 제작 타일 지도(실제 경계 아님)",
        "asOf": "2026-12-23",
        "isRealCoordinate": False,
        "dimensions": {
            "cols": GRID_COLS,
            "rows": GRID_ROWS,
        },
        "coordinateNote": "시·도 권역과 남북·동서 방향을 반영해 16×23 격자에 배치한 시각화용 타일 카토그램입니다. 실제 행정 경계·GPS 좌표가 아니며, 시·도 칩을 누르면 해당 시·도의 큰 타일로 확대해 탐색할 수 있습니다.",
        "unconfirmedAdminRegions": [
            {
                "name": "전남광주통합특별시 (2026년 7월 시행 행정구역 개편)",
                "status": "확인 안 됨",
                "reason": "GenRank GET /regions 응답 내 반영 여부 false 확인; 본 명단은 기존 229개 시군구 체계를 유지합니다.",
            },
            {
                "name": "인천광역시 제물포구·영종구·검단구 (2026년 7월 시행)",
                "status": "확인 안 됨",
                "reason": "GenRank GET /regions 응답 내 반영 여부 false 확인; 본 명단은 기존 인천 10개 시군구 체계를 유지합니다.",
            },
            {
                "name": "실제 GIS 행정 경계 기반 픽셀 좌표",
                "status": "확인 안 됨",
                "reason": "현재는 16×23 권역 배치 카토그램을 사용하며, 실좌표 경계 매핑은 후속 검토 항목입니다.",
            },
        ],
        "slotLabels": [],
    }

    DATA_DIR.mkdir(parents=True, exist_ok=True)
    live_path = DATA_DIR / "live-dataset.json"
    grid_path = DATA_DIR / "sigungu-grid-live.json"

    live_text = json.dumps(dataset, ensure_ascii=False, separators=(",", ":")) + "\n"
    grid_text = json.dumps(grid_meta, ensure_ascii=False, indent=2) + "\n"

    # 비밀값 패턴 및 답변 원문 혼입 자동 검사
    for pattern_name, regex in [
        ("grk_", r"grk_[A-Za-z0-9_-]*"),
        ("Bearer", r"\bBearer\s+"),
        ("serviceKey", r"serviceKey"),
        ("Authorization", r"\bAuthorization\b"),
        ("NEXT_PUBLIC_GENRANK", r"NEXT_PUBLIC_GENRANK"),
    ]:
        assert not re.search(regex, live_text, re.I), f"비밀값 패턴 탐지(live): {pattern_name}"
        assert not re.search(regex, grid_text, re.I), f"비밀값 패턴 탐지(grid): {pattern_name}"

    assert "response_text" not in live_text, "response_text 문자열 포함 금지!"
    leaked_fps = [fp for fp in raw_response_fingerprints if fp in live_text]
    assert not leaked_fps, f"답변 원문 조각 혼입 탐지: {len(leaked_fps)}건"

    live_path.write_text(live_text, encoding="utf-8")
    grid_path.write_text(grid_text, encoding="utf-8")

    print("\n=== BUILD SUMMARY ===")
    print(f"Total sigungu: {len(tiles)} (시·군+행정시 {sigun_summary['total']}, 자치구 {gu_summary['total']})")
    print(f"Questions: total={total_q}, domestic={len(dom_q_list)}, overseas_world={len(ovr_q_list)}")
    print(f"Valid answers: total={valid_answers_total}, domestic={dom_valid_answers_total}")
    print(f"countsByStatus: {counts_by_status}")
    print(f"sigunSummary: {sigun_summary}")
    print(f"guSummary: {gu_summary}")
    print(f"Domestic-only silent == All-60 silent: {all_silent == dom_silent}")
    print(f"Domestic-only amb0 == All-60 amb0: {all_amb0 == dom_amb0}")
    print(f"Raw fingerprint leak check: 0/{len(raw_response_fingerprints)} matched")
    print(f"Wrote: {live_path} ({len(live_text):,} bytes), {grid_path} ({len(grid_text):,} bytes)")


if __name__ == "__main__":
    main()
