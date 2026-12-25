#!/usr/bin/env python3
"""전국 시군구 재집계: collector-output/raw 의 보관 답변에서 시군구 이름 언급을 센다.
- 이름이 겹치거나 일반 낱말과 같은 곳은 같은 문맥에 시도 이름이 있을 때만 세고, 아니면 '보류'로 둔다.
- 산·봉·루·강·호·천·읍 등 자연물·누각·타 지역 고유명사에 지역명이 포함된 경우는 단독 언급으로 세지 않는다.
  다만 같은 답변에 그 시군구를 가리키는 표현(예: '강원 태백', '태백시')이 따로 있으면 센다.
- 원문은 출력 파일에 넣지 않는다.
"""
import json, re, glob, sys, collections, pathlib
OUT = pathlib.Path(__file__).resolve().parent.parent / "collector-output"
S = {
"서울":"종로구 중구 용산구 성동구 광진구 동대문구 중랑구 성북구 강북구 도봉구 노원구 은평구 서대문구 마포구 양천구 강서구 구로구 금천구 영등포구 동작구 관악구 서초구 강남구 송파구 강동구",
"부산":"중구 서구 동구 영도구 부산진구 동래구 남구 북구 해운대구 사하구 금정구 강서구 연제구 수영구 사상구 기장군",
"대구":"중구 동구 서구 남구 북구 수성구 달서구 달성군 군위군",
"인천":"중구 동구 미추홀구 연수구 남동구 부평구 계양구 서구 강화군 옹진군",
"광주":"동구 서구 남구 북구 광산구",
"대전":"동구 중구 서구 유성구 대덕구",
"울산":"중구 남구 동구 북구 울주군",
"세종":"세종시",
"경기":"수원시 성남시 의정부시 안양시 부천시 광명시 평택시 동두천시 안산시 고양시 과천시 구리시 남양주시 오산시 시흥시 군포시 의왕시 하남시 용인시 파주시 이천시 안성시 김포시 화성시 광주시 양주시 포천시 여주시 연천군 가평군 양평군",
"강원":"춘천시 원주시 강릉시 동해시 태백시 속초시 삼척시 홍천군 횡성군 영월군 평창군 정선군 철원군 화천군 양구군 인제군 고성군 양양군",
"충북":"청주시 충주시 제천시 보은군 옥천군 영동군 증평군 진천군 괴산군 음성군 단양군",
"충남":"천안시 공주시 보령시 아산시 서산시 논산시 계룡시 당진시 금산군 부여군 서천군 청양군 홍성군 예산군 태안군",
"전북":"전주시 군산시 익산시 정읍시 남원시 김제시 완주군 진안군 무주군 장수군 임실군 순창군 고창군 부안군",
"전남":"목포시 여수시 순천시 나주시 광양시 담양군 곡성군 구례군 고흥군 보성군 화순군 장흥군 강진군 해남군 영암군 무안군 함평군 영광군 장성군 완도군 진도군 신안군",
"경북":"포항시 경주시 김천시 안동시 구미시 영주시 영천시 상주시 문경시 경산시 의성군 청송군 영양군 영덕군 청도군 고령군 성주군 칠곡군 예천군 봉화군 울진군 울릉군",
"경남":"창원시 진주시 통영시 사천시 김해시 밀양시 거제시 양산시 의령군 함안군 창녕군 고성군 남해군 하동군 산청군 함양군 거창군 합천군",
"제주":"제주시 서귀포시"}
CUE = {"서울":["서울"],"부산":["부산"],"대구":["대구"],"인천":["인천"],"광주":["광주광역시","광주"],"대전":["대전"],"울산":["울산"],"세종":["세종"],
"경기":["경기"],"강원":["강원"],"충북":["충북","충청북도"],"충남":["충남","충청남도"],"전북":["전북","전라북도"],"전남":["전남","전라남도"],
"경북":["경북","경상북도"],"경남":["경남","경상남도"],"제주":["제주"]}
# 줄인 이름이 일반 낱말·다른 지명과 겹치는 곳: 줄인 이름은 시도 단서가 바로 앞에 있을 때만 인정
RISKY = set("광주 고성 화성 이천 구리 양주 동해 인제 정선 영동 음성 공주 예산 금산 청양 계룡 장수 완주 진도 장성 영광 장흥 구례 상주 영양 고령 구미 성주 사천 양산 진주 남해 거창 강화 연수 남동 사상 수영 광산 동작 달성 기장 세종 제주 여주 부여 고양 문경 청도 중랑 대덕 금정 계양 강동 강북 옹진 보성 함평 무안 안산 동대문".split())
# 서울 '동대문'(DDP·흥인지문 등 중구/종로구 권역)은 '동대문구' 정식 표기만 확정으로 인정하고 단독 '동대문'은 보류로 둔다.
FULL_ONLY = {("서울", "동대문구")}
EXTRA = {("인천","강화군"):["강화도"],("경남","거제시"):["거제도"],("전남","진도군"):["진도군"],("경남","남해군"):["남해군","남해 독일마을"],("전북","완주군"):["완주군"],("경북","울릉군"):["울릉도"],("충남","태안군"):["안면도"],("부산","수영구"):["수영구"],("전남","완도군"):["완도"]}
# 산·봉·루·강·호·천·사(사찰)·읍 및 검수에서 확인된 비지역 합성어 접미사
# ('화천산천어축제', '무주산골영화제'는 지역 축제이므로 산 예외 허용, '아산충무병원' 등은 '병원' 직결이 아니므로 유지)
SHORT_BAD_AFTER = (
    r"(?!산(?!천어|골)|봉|루|강|호(?![텔])|천|읍(?!성)|면|"
    r"사(?![과람진전실회업용이계랑선])|"
    r"맞춤|민|향대|병원|깡통시장|자락길)"
)
# 다른 지역 행정동과 겹치는 개별 접미사 제외 (예: 서울 종로구 평창동 ≠ 강원 평창군; 서울 성북동은 유지)
PER_REGION_BAD_AFTER = {
    ("강원", "평창군"): r"(?!동)",
}
# 줄인 이름 자체가 다른 지역 산·시설과 겹치는 문맥을 스캔 전 임시 마스킹(원문 변경 없이 복사본에만 적용)
REGION_EXCLUDE_RE = {
    ("경기", "안산시"): re.compile(r"서울\s*(?:\*\*)?안산|안산\s*자락길|안산\s*\|\s*\d+\s*m"),
}
rows=[]; full=collections.Counter()
for sido,names in S.items():
    for n in names.split():
        full[n]+=1; rows.append((sido,n))
assert len(rows)==len(set(rows))
H="가-힣"
def build(sido,n):
    cue="|".join(map(re.escape,CUE[sido])); short=n[:-1]
    sure=[]; doubt=[]
    if full[n]==1 and n!="광주시": sure.append(rf"(?<![{H}]){n}")
    else:
        sure.append(rf"(?:{cue})(?:특별시|광역시|특별자치도|도)?[ ,(·]*{n}"); doubt.append(rf"(?<![{H}]){n}(?![{H}]*청)")
    if len(short)>=2:
        tail = r"(?!이|양이)" if short=="고양" else (r"(?!산)" if short=="계룡" else "")
        per_bad = PER_REGION_BAD_AFTER.get((sido, n), "")
        guard = f"{tail}{SHORT_BAD_AFTER}{per_bad}"
        if (sido, n) in FULL_ONLY:
            doubt.append(rf"(?<![{H}]){short}{guard}(?!구)")
        elif short in RISKY or full[n]>1:
            sure.append(rf"(?:{cue})(?:특별시|광역시|특별자치도|도)?[ ,(·]+{short}{guard}(?![{H}]*광역)")
            doubt.append(rf"(?<![{H}]){short}{guard}")
        else:
            sure.append(rf"(?<![{H}]){short}{guard}")
    for e in EXTRA.get((sido,n),[]): sure.append(re.escape(e))
    return re.compile("|".join(sure)), (re.compile("|".join(doubt)) if doubt else None)
PAT={r:build(*r) for r in rows}
def scan(t):
    a=set(); b=set()
    for r,(s,d) in PAT.items():
        excl = REGION_EXCLUDE_RE.get(r)
        text = excl.sub(" ", t) if excl else t
        if s.search(text): a.add(r)
        elif d and d.search(text): b.add(r)
    return a,b
def run_tests():
    # (입력 문구, 기대 확정 집합, 선택: 기대 보류 집합)
    cases = [
        ("강원 고성과 속초", {("강원","고성군"),("강원","속초시")}, None),
        ("고양이 카페", set(), None),
        ("예산이 넉넉하면 경주", {("경북","경주시")}, None),
        ("부산 해운대, 서울 종로", {("부산","해운대구"),("서울","종로구")}, None),
        ("충남 예산 출렁다리", {("충남","예산군")}, None),
        ("수원 화성", {("경기","수원시")}, None),
        ("남양주", {("경기","남양주시")}, None),
        ("전남광주", set(), None),
        ("제주 서귀포", {("제주","서귀포시")}, None),
        ("대구 중구 동성로", {("대구","중구")}, None),
        # 검수 확인 잘못된 일치 회귀 시험
        ("부석사 일주문에서 안양루로 이어지는 길목", set(), set()),
        ("계룡산은 장군봉과 연천봉 일대의 눈꽃 숲", set(), set()),
        ("600종의 경산호가 있어 산호 다양성", set(), set()),
        ("캐나다의 다문화 도시, 원주민 문화", set(), set()),
        ("커플에게 안성맞춤입니다", set(), set()),
        ("안성맞춤남사당바우덕이축제 (경기 안성)", {("경기","안성시")}, set()),
        ("서울 안산 자락길 순환 코스", set(), set()),
        ("안산 | 296m | 약 1시간 30분", set(), set()),
        ("아차산 또는 안산", set(), {("경기","안산시")}),
        ("경기 안산 대부도", {("경기","안산시")}, set()),
        ("안산시 단원구", {("경기","안산시")}, set()),
        ("서귀포시 남원읍에 있는 식물원", {("제주","서귀포시")}, set()),
        ("전북 남원 광한루원", {("전북","남원시")}, set()),
        ("관악산 바위 능선", set(), set()),
        ("도봉산 둘레길 코스", set(), set()),
        ("도봉권에서는 서울창포원 등", {("서울","도봉구")}, set()),
        ("태백산 눈꽃 산행", set(), set()),
        ("태백산 눈축제 — 강원 태백", {("강원","태백시")}, set()),
        ("태백시 황지연못", {("강원","태백시")}, set()),
        # 추가 확인 잘못된 일치 회귀 시험
        ("부산 부평깡통시장 야시장 먹거리", set(), set()),
        ("천안의 순천향대 천안병원", {("충남","천안시")}, set()),
        ("강원 영동권 대형 종합병원(아산병원 등)", set(), {("충북","영동군")}),
        ("아산충무병원은 모종동에 있고", {("충남","아산시")}, set()),
        ("타이베이 전통 사원인 용산사", set(), set()),
        ("평창동에 있는 테마공원, 서울의 밤", set(), set()),
        ("홍천강 꽁꽁축제 홍천강변 일원", set(), set()),
        ("지리산과 합천호를 한눈에", set(), set()),
        ("단양강 잔도, 국립세종수목원", set(), set()),
        ("단양군 단양강 잔도", {("충북","단양군")}, set()),
        ("DDP(동대문디자인플라자)", set(), {("서울","동대문구")}),
        ("서울 (동대문) 토요코인 서울동대문2", set(), {("서울","동대문구")}),
        ("서울 동대문구 청량리", {("서울","동대문구")}, set()),
        # 축제·합성어 정상 집계 유지 시험
        ("화천산천어축제", {("강원","화천군")}, set()),
        ("무주산골영화제", {("전북","무주군")}, set()),
        ("동래읍성축제", {("부산","동래구")}, set()),
        ("청송사과축제", {("경북","청송군")}, set()),
        ("우리옛돌박물관 (성북동)", {("서울","성북구")}, set()),
        ("전주는 덕진공원과 전주천", {("전북","전주시")}, set()),
    ]
    failed = 0
    for text, want_sure, want_doubt in cases:
        got_sure, got_doubt = scan(text)
        ok = (got_sure == want_sure) and (want_doubt is None or got_doubt == want_doubt)
        if not ok:
            failed += 1
            print(f"TEST FAIL: {text!r} -> sure={got_sure} (기대 {want_sure}), doubt={got_doubt} (기대 {want_doubt})")
    print(f"내장 규칙 시험: {len(cases)-failed}/{len(cases)} 통과")
    if failed:
        sys.exit(1)

if __name__=="__main__":
    print("시군구", len(rows))
    run_tests()
    texts=[]; qs={}; seen=set()
    for f in glob.glob(str(OUT/"raw/T3_*questions.json")):
        for q in json.load(open(f))["payload"].get("questions",[]): qs[q["slug"]]=q.get("text","")
    for f in sorted(glob.glob(str(OUT/"raw/T4_*.json"))):
        for item in json.load(open(f))["payload"].get("results",[]):
            slug=item.get("slug") or (item.get("question") or {}).get("slug")
            if slug in seen: continue
            seen.add(slug)
            for r in item.get("responses",[]):
                if r.get("status")=="ok" and r.get("response_text"): texts.append((slug,r.get("model_id"),r["response_text"]))
    if not texts: sys.exit("답변 없음(수집 전)")
    m=collections.Counter(); amb=collections.Counter(); mq=collections.defaultdict(set)
    for slug,mod,t in texts:
        a,b=scan(t)
        for r in a: m[r]+=1; mq[r].add(slug)
        for r in b: amb[r]+=1
    zero=[r for r in rows if m[r]==0]
    print("답변",len(texts),"질문",len(seen),"언급",len(rows)-len(zero),"0회",len(zero),"그중 보류",sum(1 for r in zero if amb[r]))
    out={"answers":len(texts),"questions":len(seen),"sigungu":[{"sido":s,"name":n,"mentions":m[(s,n)],"questions":len(mq[(s,n)]),"ambiguous":amb[(s,n)]} for s,n in rows]}
    json.dump(out,open(OUT/"nationwide-match.json","w"),ensure_ascii=False,indent=1)
    print("상위",[(n,c) for (s,n),c in m.most_common(25)])
    print("0회",[f"{s} {n}{'?' if amb[(s,n)] else ''}" for s,n in zero])
