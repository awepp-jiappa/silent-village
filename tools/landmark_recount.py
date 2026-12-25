#!/usr/bin/env python3
"""확정 0회(기존 58곳) 대상 대표 관광지·산·강·시장·축제 재집계 규칙.

- 그 지역에만 속하는 고유 관광지(exclusive)가 원본 답변(360건)에 나오면
  'landmark_only'(관광지로만 언급)로 분리한다.
- 여러 지역에 걸친 산·강·국립공원·경계 명소(shared_geo)만 나온 곳은
  'insufficient_data'(판정 보류)로 옮긴다. 판단이 갈리면 보류를 고른다.
- 둘 다 0건인 곳만 확정 0회('silent')로 유지한다.
- 출력 데이터에는 답변 원문을 절대 포함하지 않는다.
"""
from __future__ import annotations

import collections
import re
from dataclasses import dataclass


@dataclass(frozen=True)
class RegionRecountRule:
    sido: str
    name: str
    # 공식 출처(관광 누리집, 2026-12-24 HTTP 200 확인)
    source_label: str
    source_url: str
    # 5개 범주 대표 이름 목록(문서·검수 표 생성용)
    attractions: tuple[str, ...]
    mountains: tuple[str, ...]
    rivers: tuple[str, ...]
    markets: tuple[str, ...]
    festivals: tuple[str, ...]
    # 그 지역에만 속하는 관광지(매칭 표시명, 정규식) 리스트
    exclusive_patterns: tuple[tuple[str, re.Pattern[str]], ...]
    # 여러 지역에 걸친 산·강·경계 명소(표시명, 정규식) 리스트
    shared_geo_patterns: tuple[tuple[str, re.Pattern[str]], ...]


def _p(expr: str) -> re.Pattern[str]:
    return re.compile(expr)


# 공유 산·강·국립공원 재사용 패턴(타 지명·일반 낱말 오일치 방어)
RE_HANGANG = _p(r"(?<![북남가-힣])한강")
RE_NAMHANGANG = _p(r"남한강")
RE_HANTANGANG = _p(r"한탄강")
RE_SOYANGGANG = _p(r"소양강")
RE_GEUMGANG = _p(r"(?<![가-힣])금강(?![굴산사])")
RE_SEOMJINGANG = _p(r"섬진강")
RE_YEONGSANGANG = _p(r"영산강")
RE_NAKDONGGANG = _p(r"낙동강")
RE_NAMGANG = _p(r"(?<![가-힣])남강|진주남강유등축제")
RE_DAECHEONGHO = _p(r"대청호")

RE_BUKHANSAN = _p(r"북한산")
RE_DOBUNGSAN = _p(r"도봉산")
RE_SURAKSAN = _p(r"수락산")
RE_ACHASAN = _p(r"아차산")
RE_YONGMASAN = _p(r"용마산")
RE_GWANAKSAN = _p(r"관악산")
RE_HWANGRYEONGSAN = _p(r"황령산")
RE_GEUMNYEONSAN = _p(r"금련산")
RE_PALGONGSAN = _p(r"팔공산")
RE_GATBAWI = _p(r"갓바위")
RE_GYERYONGSAN = _p(r"계룡산")
RE_WOLCHULSAN = _p(r"월출산")
RE_DADOEHAE = _p(r"다도해해상(?:국립공원)?")
RE_GAYASAN = _p(r"가야산")
RE_SOBAEKSAN = _p(r"소백산")
RE_WORAKSAN = _p(r"월악산")
RE_SONGRISAN = _p(r"속리산")
RE_JIRISAN = _p(r"지리산")


RULES: tuple[RegionRecountRule, ...] = (
    # --- 서울 5구 ---
    RegionRecountRule(
        "서울", "중랑구",
        "중랑구청 누리집", "https://www.jungnang.go.kr/",
        ("망우역사문화공원", "중랑캠핑숲", "용마폭포공원", "서울장미공원"),
        ("용마산", "봉화산", "망우산", "아차산"),
        ("중랑천", "묵동천"),
        ("우림시장", "중랑동부시장", "면목시장", "동원전통시장"),
        ("서울중랑장미축제", "용마폭포문화예술축제"),
        (),
        (("용마산", RE_YONGMASAN), ("아차산", RE_ACHASAN)),
    ),
    RegionRecountRule(
        "서울", "강북구",
        "강북구 문화관광", "https://www.gangbuk.go.kr/www/contents.do?key=3013",
        ("솔밭근린공원", "북서울꿈의숲", "국립4.19민주묘지", "화계사", "우이령길"),
        ("북한산", "오패산"),
        ("우이천",),
        ("수유전통시장", "백년시장", "장미원골목시장"),
        ("강북 백맥축제", "4.19혁명국민문화제"),
        (("솔밭근린공원", _p(r"솔밭근린공원")),),
        (("북한산", RE_BUKHANSAN),),
    ),
    RegionRecountRule(
        "서울", "양천구",
        "양천구청 누리집", "https://www.yangcheon.go.kr/",
        ("서서울호수공원", "파리공원", "오목공원", "갈산공원", "목동종합운동장"),
        ("용왕산", "계남산", "능골산", "지양산"),
        ("안양천",),
        ("목사랑전통시장", "신영시장", "목동깨비시장", "경창시장"),
        ("양천가족거리축제", "목사랑 막나눔 어술렁축제"),
        (),
        (),
    ),
    RegionRecountRule(
        "서울", "관악구",
        "관악구 문화관광", "https://www.gwanak.go.kr/site/gwanak/05/10501010000002021051708.jsp",
        ("서울시립 남서울미술관", "낙성대공원", "샤로수길", "신림순대타운", "서울대학교"),
        ("관악산", "삼성산"),
        ("별빛내린천(도림천)",),
        ("신원시장", "관악신사시장", "인헌시장"),
        ("관악강감찬축제", "관악별빛산책"),
        (("남서울미술관", _p(r"남서울미술관")),),
        (("관악산", RE_GWANAKSAN),),
    ),
    RegionRecountRule(
        "서울", "강동구",
        "강동구청 누리집", "https://www.gangdong.go.kr/",
        ("서울 암사동 유적", "허브천문공원", "강풀만화거리", "길동생태공원", "광나루한강공원"),
        ("일자산", "고덕산"),
        ("한강", "고덕천", "성내천"),
        ("암사종합시장", "성내전통시장", "명일전통시장", "둔촌역전통시장"),
        ("강동선사문화축제",),
        (),
        (("한강", RE_HANGANG),),
    ),
    # --- 부산 5구 + 울산 1구 ---
    RegionRecountRule(
        "부산", "남구",
        "부산 남구청 누리집", "https://www.bsnamgu.go.kr/",
        ("이기대 수변공원", "오륙도 스카이워크", "UN기념공원", "평화공원", "부산박물관"),
        ("황령산", "금련산", "장자산"),
        ("수영만", "대연천"),
        ("못골골목시장", "용호중리시장", "우암자유시장"),
        ("UN평화축제",),
        (("이기대", _p(r"이기대")),),
        (("황령산", RE_HWANGRYEONGSAN), ("금련산", RE_GEUMNYEONSAN)),
    ),
    RegionRecountRule(
        "부산", "사하구",
        "사하구 문화관광", "https://www.saha.go.kr/tour/main.do",
        ("감천문화마을", "다대포해수욕장", "부산현대미술관", "을숙도", "장림포구", "몰운대"),
        ("승학산", "아미산"),
        ("낙동강 하구", "괴정천"),
        ("괴정골목시장", "신평골목시장", "하단오일상설시장"),
        ("감천문화마을 골목축제", "다대포어항문화축제"),
        (
            ("감천문화마을", _p(r"감천문화마을")),
            ("다대포해수욕장", _p(r"다대포(?:해수욕장)?")),
            ("부산현대미술관", _p(r"부산현대미술관")),
        ),
        (("낙동강", RE_NAKDONGGANG),),
    ),
    RegionRecountRule(
        "부산", "금정구",
        "금정구 문화관광", "https://www.geumjeong.go.kr/tour/index.do",
        ("범어사", "금정산성", "회동수원지", "스포원파크", "부산대 젊음의 거리"),
        ("금정산", "윤산", "계명봉"),
        ("수영강", "온천천"),
        ("서동미로시장", "부곡시장", "구서오시게시장"),
        ("금정산성축제",),
        (),
        (),
    ),
    RegionRecountRule(
        "부산", "연제구",
        "연제구청 누리집", "https://www.yeonje.go.kr/",
        ("연산동 고분군", "배산성지", "부산아시아드주경기장", "온천천 시민공원", "마하사"),
        ("배산", "황령산", "금련산"),
        ("온천천", "수영강"),
        ("연동골목시장", "거제시장", "연서시장"),
        ("연제고분판타지축제", "연산문화축제"),
        (),
        (("황령산", RE_HWANGRYEONGSAN), ("금련산", RE_GEUMNYEONSAN)),
    ),
    RegionRecountRule(
        "부산", "사상구",
        "사상구청 누리집", "https://www.sasang.go.kr/",
        ("삼락생태공원", "운수사", "부산도서관", "사상인디스테이션"),
        ("백양산", "엄광산", "승학산"),
        ("낙동강",),
        ("사상시장", "덕포시장", "엄궁농산물도매시장"),
        ("사상강변축제", "부산국제록페스티벌"),
        (),
        (("낙동강", RE_NAKDONGGANG),),
    ),
    RegionRecountRule(
        "울산", "남구",
        "울산 남구청 누리집", "https://www.ulsannamgu.go.kr/",
        ("장생포 고래문화특구", "울산대공원", "선암호수공원", "삼호대숲", "울산박물관"),
        ("남산", "신선산"),
        ("태화강", "여천천"),
        ("수암종합시장", "신정상가시장", "울산번개시장", "야음상가시장"),
        ("울산고래축제", "울산공업축제", "태화강 마두희 축제"),
        (),
        (),
    ),
    # --- 대구 2구 2군 + 광주 2구 + 대전 1구 ---
    RegionRecountRule(
        "대구", "남구",
        "대구 남구 문화관광", "https://nam.daegu.kr/",
        ("앞산전망대", "앞산빨래터공원", "안지랑곱창골목", "고산골 공룡공원", "대명공연거리"),
        ("앞산", "산성산"),
        ("신천",),
        ("안지랑곱창골목", "봉덕신시장", "대명시장"),
        ("대구앞산축제(대덕제)", "앞산 해넘이 축제"),
        (("안지랑 곱창골목", _p(r"안지랑(?:\s*곱창골목)?")),),
        (),
    ),
    RegionRecountRule(
        "대구", "달서구",
        "대구광역시 문화관광", "https://tour.daegu.go.kr/",
        ("이월드·83타워", "두류공원", "대구수목원", "월광수변공원", "학산공원", "달서선사관"),
        ("와룡산", "학산", "앞산"),
        ("낙동강", "금호강", "진천천"),
        ("서남신시장", "와룡시장", "송현시장"),
        ("대구치맥페스티벌", "이월드 블라썸 피크닉", "달서선사문화체험축제"),
        (
            ("이월드", _p(r"(?:대구\s*)?이월드")),
            ("대구치맥페스티벌", _p(r"대구치맥페스티벌")),
            ("학산공원", _p(r"대구\s*\|\s*학산공원")),
        ),
        (("낙동강", RE_NAKDONGGANG),),
    ),
    RegionRecountRule(
        "대구", "달성군",
        "달성군청 누리집", "https://www.dalseong.daegu.kr/",
        ("송해공원", "사문진주막촌", "마비정 벽화마을", "도동서원", "강정보 디아크", "국립대구과학관"),
        ("비슬산", "최정산", "앞산"),
        ("낙동강", "금호강", "신천"),
        ("현풍백년도깨비시장", "화원시장"),
        ("비슬산 참꽃문화제", "달성 100대 피아노"),
        (),
        (("낙동강", RE_NAKDONGGANG),),
    ),
    RegionRecountRule(
        "대구", "군위군",
        "군위군청 누리집", "https://www.gunwi.go.kr/",
        ("한밤마을 돌담길", "삼국유사테마파크", "화본역·화본마을", "군위 삼존석굴", "인각사", "사유원"),
        ("팔공산", "화산"),
        ("위천", "남천"),
        ("군위전통시장", "의흥시장"),
        ("삼국유사 문화축제", "한밤마을 돌담길 걷기축제"),
        (),
        (("팔공산", RE_PALGONGSAN),),
    ),
    RegionRecountRule(
        "광주", "남구",
        "광주 남구청 누리집", "https://www.namgu.gwangju.kr/",
        ("양림동 역사문화마을", "펭귄마을", "광주사직공원", "광주시립수목원", "포충사"),
        ("금당산", "제봉산", "분적산"),
        ("영산강", "광주천"),
        ("무등시장", "봉선시장"),
        ("굿모닝 양림", "광주칠석고싸움놀이축제"),
        (),
        (("영산강", RE_YEONGSANGANG),),
    ),
    RegionRecountRule(
        "광주", "광산구",
        "광산구 문화관광", "https://www.gwangsan.go.kr/culture/",
        ("1913송정역시장", "월봉서원", "황룡친수공원", "송산유원지", "풍영정", "용아생가"),
        ("어등산", "용진산"),
        ("영산강", "황룡강"),
        ("1913송정역시장", "송정5일시장", "월곡시장"),
        ("광산우리밀축제", "광산 세계야시장", "1913송정역시장 맥주페스타"),
        (),
        (("영산강", RE_YEONGSANGANG),),
    ),
    RegionRecountRule(
        "대전", "대덕구",
        "대덕구 문화관광", "https://www.daedeok.go.kr/tour/index.do",
        ("계족산 황톳길", "대청댐·대청공원", "동춘당", "금강로하스해피로드", "오정동 선교사촌"),
        ("계족산",),
        ("대청호", "금강", "갑천"),
        ("신탄진전통시장", "중리전통시장", "법동전통시장"),
        ("대덕물빛축제", "대덕대청호물결축제"),
        (),
        (("대청호", RE_DAECHEONGHO), ("금강", RE_GEUMGANG)),
    ),
    # --- 인천 2구 1군 + 경기 10시군 ---
    RegionRecountRule(
        "인천", "미추홀구",
        "미추홀구 문화관광", "https://www.michuhol.go.kr/culture/",
        ("수봉공원", "인천문학경기장", "인천도호부관아", "인천향교", "송암미술관"),
        ("수봉산", "문학산"),
        ("승기천",),
        ("신기시장", "석바위시장", "용현시장", "토금시장"),
        ("수봉산페스티벌", "주안미디어문화축제"),
        (),
        (),
    ),
    RegionRecountRule(
        "인천", "연수구",
        "연수구청 누리집", "https://www.yeonsu.go.kr/",
        ("송도센트럴파크", "국립세계문자박물관", "송도 G타워", "경원재 앰배서더 인천", "능허대공원", "트라이보울"),
        ("청량산", "문학산"),
        ("승기천", "서해(송도)"),
        ("옥련시장",),
        ("인천펜타포트 음악페스티벌", "연수 능허대 문화축제"),
        (
            ("송도센트럴파크", _p(r"송도\s*센트럴파크")),
            ("국립세계문자박물관", _p(r"국립세계문자박물관")),
            ("송도 G타워", _p(r"송도\s*G타워")),
            ("경원재 앰배서더 인천", _p(r"경원재\s*앰배서더\s*인천")),
            ("쉐라톤 그랜드 인천", _p(r"쉐라톤\s*그랜드\s*인천")),
            ("인천펜타포트 음악페스티벌", _p(r"인천펜타포트(?:\s*음악페스티벌)?")),
        ),
        (),
    ),
    RegionRecountRule(
        "인천", "옹진군",
        "옹진군 문화관광", "https://www.ongjin.go.kr/open_content/tour/",
        ("백령도", "대청도", "덕적도", "영흥도", "노가리해변", "선재도", "굴업도"),
        ("비조봉(덕적도)", "국사봉"),
        ("서해(서해5도)",),
        ("연평바다시장", "영흥수산물직판장"),
        ("백령·대청 보물축제", "장봉도 벚꽃축제"),
        (
            ("영흥도", _p(r"영흥도")),
            ("노가리해변", _p(r"노가리해변")),
            ("선재도", _p(r"선재도")),
        ),
        (),
    ),
    RegionRecountRule(
        "경기", "의정부시",
        "의정부시청 누리집", "https://www.ui4u.go.kr/",
        ("회룡사", "망월사", "의정부미술도서관", "의정부음악도서관", "부대찌개거리"),
        ("도봉산", "수락산", "사패산", "북한산"),
        ("중랑천", "부용천"),
        ("의정부제일시장",),
        ("회룡문화제", "의정부음악극축제"),
        (),
        (("도봉산", RE_DOBUNGSAN), ("수락산", RE_SURAKSAN), ("북한산", RE_BUKHANSAN)),
    ),
    RegionRecountRule(
        "경기", "안양시",
        "안양시 문화관광", "https://www.anyang.go.kr/tour/",
        ("안양예술공원", "병목안시민공원", "평촌중앙공원", "망해암", "만안교"),
        ("관악산", "삼성산", "수리산", "모락산"),
        ("안양천", "학의천"),
        ("안양중앙시장", "관양시장", "호계종합시장"),
        ("안양춤축제", "충훈벚꽃축제"),
        (),
        (("관악산", RE_GWANAKSAN),),
    ),
    RegionRecountRule(
        "경기", "평택시",
        "평택시 문화관광", "https://www.pyeongtaek.go.kr/tour",
        ("평택호 관광단지", "소풍정원", "배다리생태공원", "원평나루 갈대숲", "평택항"),
        ("무봉산", "부락산", "마안산"),
        ("안성천", "진위천"),
        ("통복시장", "평택국제중앙시장", "안중시장"),
        ("평택원평나루 억새축제", "평택마시멜롱축제"),
        (),
        (),
    ),
    RegionRecountRule(
        "경기", "동두천시",
        "동두천시 문화관광", "https://www.ddc.go.kr/tour/",
        ("소요산·자재암", "보산동 관광특구", "자유수호평화박물관", "경기북부어린이박물관", "탑동계곡"),
        ("소요산", "왕방산", "마차산"),
        ("신천",),
        ("동두천 큰시장", "동두천 중앙시장"),
        ("동두천 락페스티벌", "소요단풍문화제"),
        (),
        (),
    ),
    RegionRecountRule(
        "경기", "구리시",
        "구리시청 누리집", "https://www.guri.go.kr/",
        ("동구릉", "고구려대장간마을", "장자호수공원", "구리한강시민공원", "구리타워"),
        ("아차산", "구릉산", "검배산"),
        ("한강", "왕숙천"),
        ("구리전통시장", "구리농수산물도매시장"),
        ("구리 유채꽃·코스모스 축제",),
        (),
        (("아차산", RE_ACHASAN), ("한강", RE_HANGANG)),
    ),
    RegionRecountRule(
        "경기", "오산시",
        "오산시청 누리집", "https://www.osan.go.kr/",
        ("독산성·세마대지", "물향기수목원", "고인돌공원", "오산버드파크", "죽미령 평화공원"),
        ("독산", "여계산"),
        ("오산천",),
        ("오산오색시장",),
        ("독산성문화제", "오산 야맥축제"),
        (),
        (),
    ),
    RegionRecountRule(
        "경기", "군포시",
        "군포시청 누리집", "https://www.gunpo.go.kr/",
        ("철쭉동산", "수리사", "반월호수", "초막골생태공원", "덕고개당숲"),
        ("수리산", "밤바위산"),
        ("안양천",),
        ("산본전통시장", "군포역전시장"),
        ("군포철쭉축제",),
        (),
        (),
    ),
    RegionRecountRule(
        "경기", "김포시",
        "김포시청 누리집", "https://www.gimpo.go.kr/",
        ("애기봉평화생태공원", "대명항", "문수산성", "라베니체", "김포 장릉", "덕포진"),
        ("문수산", "가현산"),
        ("한강", "염하", "경인아라뱃길"),
        ("김포5일장", "양곡오라니장터"),
        ("김포아라마린페스티벌", "김포라베니체축제"),
        (),
        (("한강", RE_HANGANG),),
    ),
    RegionRecountRule(
        "경기", "여주시",
        "여주세종문화관광재단", "https://www.yjcf.or.kr/",
        ("신륵사", "세종대왕릉(영릉)", "명성황후생가", "파사성", "강천섬", "당남리섬"),
        ("황학산", "싸리산"),
        ("남한강", "청미천"),
        ("여주한글시장", "여주세종시장"),
        ("여주오곡나루축제", "여주도자기축제"),
        (),
        (("남한강", RE_NAMHANGANG),),
    ),
    RegionRecountRule(
        "경기", "연천군",
        "연천군 문화관광", "https://www.yeoncheon.go.kr/tour/",
        ("재인폭포", "전곡리유적·선사박물관", "호로고루", "태풍전망대", "숭의전지"),
        ("고대산", "감악산", "마차산"),
        ("한탄강", "임진강", "차탄천"),
        ("전곡전통시장", "연천전통시장"),
        ("연천 구석기축제", "연천 율무축제"),
        (),
        (("한탄강", RE_HANTANGANG),),
    ),
    # --- 강원 1 + 충북 3 + 충남 3 ---
    RegionRecountRule(
        "강원", "양구군",
        "양구군 문화관광", "https://www.ygtour.kr/",
        ("양구수목원", "한반도섬", "두타연", "박수근미술관", "펀치볼", "국토정중앙천문대"),
        ("대암산", "대우산", "봉화산", "사명산"),
        ("소양강", "파로호"),
        ("양구중앙시장",),
        ("청춘양구 곰취축제", "국토정중앙 배꼽축제"),
        (),
        (("소양강", RE_SOYANGGANG),),
    ),
    RegionRecountRule(
        "충북", "옥천군",
        "옥천군 문화관광", "https://www.oc.go.kr/tour/index.do",
        ("향수호수길", "둔주봉 한반도지형", "부소담악", "용암사", "장령산자연휴양림", "정지용생가"),
        ("대성산", "장령산"),
        ("금강", "대청호"),
        ("옥천공설시장",),
        ("옥천묘목축제", "지용제"),
        (("향수호수길", _p(r"향수호수길")),),
        (("대청호", RE_DAECHEONGHO), ("금강", RE_GEUMGANG)),
    ),
    RegionRecountRule(
        "충북", "진천군",
        "진천군 문화관광", "https://www.jincheon.go.kr/tour/index.do",
        ("진천 농다리", "초평호 미르309 출렁다리", "한반도지형 전망공원", "보탑사", "배티성지"),
        ("두타산", "만뢰산"),
        ("미호강", "초평호", "백곡저수지"),
        ("생거진천 전통시장",),
        ("생거진천 농다리축제", "생거진천 문화축제"),
        (),
        (),
    ),
    RegionRecountRule(
        "충북", "음성군",
        "음성군 문화관광", "https://www.eumseong.go.kr/tour/index.do",
        ("반기문 생가·평화기념관", "한독의약박물관", "봉학골 산림욕장", "설성공원", "철박물관"),
        ("가섭산", "수레의산"),
        ("미호강", "응천", "청미천"),
        ("음성전통시장", "무극전통시장"),
        ("음성품바축제", "음성명작페스티벌"),
        (),
        (),
    ),
    RegionRecountRule(
        "충남", "계룡시",
        "계룡시문화관광재단", "https://www.gcfct.org/",
        ("계룡산 천황봉", "사계고택", "향적산 치유의 숲", "암용추", "입암수변공원", "괴목정"),
        ("계룡산", "향적산"),
        ("두계천",),
        ("계룡엄사상점가",),
        ("계룡軍문화축제",),
        (),
        (("계룡산", RE_GYERYONGSAN),),
    ),
    RegionRecountRule(
        "충남", "금산군",
        "금산군 문화관광", "https://www.geumsan.go.kr/tour/",
        ("적벽강 비단물길", "월영산 출렁다리", "칠백의총", "보석사", "금산산림문화타운"),
        ("대둔산", "서대산", "진악산", "월영산"),
        ("금강", "적벽강", "유등천"),
        ("금산인삼약초시장", "금산국제인삼시장"),
        ("금산세계인삼축제", "금산삼계탕축제"),
        (),
        (("금강", RE_GEUMGANG),),
    ),
    RegionRecountRule(
        "충남", "홍성군",
        "홍주문화관광재단", "https://hongju.or.kr/",
        ("홍주읍성", "남당항", "고암이응노생가기념관", "한용운·김좌진 생가지", "홍성스카이타워"),
        ("용봉산", "오서산"),
        ("천수만", "삽교천", "광천천"),
        ("홍성전통시장", "광천전통시장"),
        ("홍성글로벌바비큐페스티벌", "광천토굴새우젓·조미김축제"),
        (),
        (),
    ),
    # --- 전북 3 + 전남 5 ---
    RegionRecountRule(
        "전북", "김제시",
        "김제시 문화관광", "https://www.gimje.go.kr/tour/index.do",
        ("벽골제", "금산사", "아리랑문학마을", "망해사", "심포항"),
        ("모악산", "구성산"),
        ("만경강", "동진강", "원평천"),
        ("김제전통시장",),
        ("김제지평선축제", "모악산축제"),
        (),
        (),
    ),
    RegionRecountRule(
        "전북", "진안군",
        "진안군 문화관광", "https://www.jinan.go.kr/tour/index.do",
        ("마이산 도립공원", "운일암반일암", "용담호", "데미샘자연휴양림", "부귀 메타세쿼이아길"),
        ("마이산", "운장산", "구봉산", "성수산"),
        ("금강", "섬진강", "용담호"),
        ("진안고원시장",),
        ("진안홍삼축제", "운일암반일암계곡축제"),
        (),
        (("금강", RE_GEUMGANG), ("섬진강", RE_SEOMJINGANG)),
    ),
    RegionRecountRule(
        "전북", "임실군",
        "임실군 문화관광", "https://www.imsil.go.kr/tour/index.do",
        ("임실치즈테마파크", "옥정호 출렁다리·붕어섬", "사선대", "오수의견관광지", "필봉문화촌"),
        ("성수산", "국사봉"),
        ("섬진강", "옥정호", "오수천"),
        ("임실시장", "오수시장"),
        ("임실N치즈축제", "의견문화제"),
        (),
        (("섬진강", RE_SEOMJINGANG),),
    ),
    RegionRecountRule(
        "전남", "광양시",
        "광양시 문화관광", "https://www.gwangyang.go.kr/tour/",
        ("광양매화마을", "배알도 섬정원·망덕포구", "옥룡사지 동백숲", "구봉산 전망대", "이순신대교"),
        ("백운산", "구봉산"),
        ("섬진강", "광양만"),
        ("광양5일시장", "중마시장"),
        ("광양매화축제", "광양전어축제"),
        (),
        (("섬진강", RE_SEOMJINGANG),),
    ),
    RegionRecountRule(
        "전남", "곡성군",
        "곡성군 문화관광", "https://www.gokseong.go.kr/tour/",
        ("섬진강기차마을", "대황강 출렁다리", "섬진강 침실습지", "도림사", "태안사", "압록유원지"),
        ("동악산", "봉두산", "설산"),
        ("섬진강", "보성강(대황강)"),
        ("곡성기차마을전통시장", "석곡시장"),
        ("곡성세계장미축제", "곡성심청어린이대축제"),
        (),
        (("섬진강", RE_SEOMJINGANG),),
    ),
    RegionRecountRule(
        "전남", "장흥군",
        "장흥군 문화관광", "https://www.jangheung.go.kr/tour/",
        ("정남진 편백숲 우드랜드", "천관산", "보림사", "선학동마을", "소등섬", "정남진 전망대"),
        ("천관산", "제암산", "억불산"),
        ("탐진강", "득량만"),
        ("정남진장흥토요시장",),
        ("정남진 장흥 물축제", "천관산 억새제"),
        (("천관산", _p(r"천관산")),),
        (),
    ),
    RegionRecountRule(
        "전남", "강진군",
        "강진군청 누리집", "https://www.gangjin.go.kr/",
        ("다산초당", "백련사", "영랑생가", "가우도 출렁다리", "전라병영성", "고려청자박물관"),
        ("월출산", "만덕산", "주작산", "덕룡산"),
        ("탐진강", "강진만"),
        ("강진읍시장", "마량놀토수산시장"),
        ("강진청자축제", "강진만 춤추는 갈대축제"),
        (),
        (("월출산", RE_WOLCHULSAN),),
    ),
    RegionRecountRule(
        "전남", "진도군",
        "진도군청 누리집", "https://www.jindo.go.kr/",
        ("운림산방", "세방낙조", "진도 신비의 바닷길", "관매도", "진도대교·울돌목", "남도진성"),
        ("첨찰산", "여귀산", "동석산"),
        ("다도해해상국립공원", "울돌목"),
        ("진도아리랑시장(조금시장)",),
        ("진도 신비의 바닷길 축제", "명량대첩축제"),
        (),
        (("다도해해상국립공원", RE_DADOEHAE),),
    ),
    # --- 경북 7 ---
    RegionRecountRule(
        "경북", "영천시",
        "영천시 문화관광", "https://www.yc.go.kr/tour/",
        ("보현산 천문대", "보현산댐 출렁다리", "은해사", "임고서원", "영천한의마을", "별별미술마을"),
        ("보현산", "팔공산", "운주산"),
        ("금호강", "자호천"),
        ("영천공설시장",),
        ("영천보현산별빛축제", "영천한약축제"),
        (),
        (("팔공산", RE_PALGONGSAN),),
    ),
    RegionRecountRule(
        "경북", "문경시",
        "문경시 문화관광", "https://www.gbmg.go.kr/tour/",
        ("문경새재 도립공원", "문경 에코랄라", "진남교반·고모산성", "봉암사", "선유동·용추·쌍룡계곡"),
        ("주흘산", "조령산", "대야산", "월악산", "속리산"),
        ("낙동강", "영강", "조령천"),
        ("문경중앙시장", "점촌전통시장"),
        ("문경찻사발축제", "문경사과축제"),
        (),
        (("낙동강", RE_NAKDONGGANG), ("월악산", RE_WORAKSAN), ("속리산", RE_SONGRISAN)),
    ),
    RegionRecountRule(
        "경북", "경산시",
        "경산시 문화관광", "https://www.gbgs.go.kr/open_content/tour/index.do",
        ("팔공산 갓바위(관봉)", "반곡지", "삼성현역사문화공원", "남매지", "자인계정숲"),
        ("팔공산", "성암산"),
        ("금호강", "남천"),
        ("경산공설시장", "하양공설시장"),
        ("경산 갓바위 소원성취축제", "경산자인단오제"),
        (),
        (("팔공산", RE_PALGONGSAN), ("갓바위(대구·경산 경계)", RE_GATBAWI)),
    ),
    RegionRecountRule(
        "경북", "의성군",
        "의성군 문화관광", "https://www.usc.go.kr/tour/",
        ("고운사", "조문국사적지", "빙계계곡", "사촌마을", "산수유마을", "낙단보"),
        ("금성산", "비봉산"),
        ("낙동강", "위천"),
        ("의성전통시장", "안계전통시장"),
        ("의성슈퍼푸드마늘축제",),
        (),
        (("낙동강", RE_NAKDONGGANG),),
    ),
    RegionRecountRule(
        "경북", "청도군",
        "청도군 문화관광", "https://www.cheongdo.go.kr/tour/",
        ("청도읍성", "운문사", "청도 와인터널", "청도레일바이크", "청도신화랑풍류마을", "낙대폭포"),
        ("운문산", "비슬산", "가지산", "화악산"),
        ("청도천", "동창천"),
        ("청도공설시장",),
        ("청도반시축제", "청도세계코미디아트페스티벌"),
        (),
        (),
    ),
    RegionRecountRule(
        "경북", "성주군",
        "성주군 문화관광", "https://www.sj.go.kr/tour/",
        ("성밖숲", "한개마을", "세종대왕자태실", "성산동 고분군", "회연서원", "독용산성"),
        ("가야산", "독용산"),
        ("낙동강", "이천", "성주호"),
        ("성주전통시장",),
        ("성주참외&생명문화축제",),
        (),
        (("가야산", RE_GAYASAN), ("낙동강", RE_NAKDONGGANG)),
    ),
    RegionRecountRule(
        "경북", "예천군",
        "예천군 문화관광", "https://www.ycg.kr/tour/",
        ("회룡포", "삼강주막", "금당실전통마을", "초간정", "용문사", "예천곤충생태원"),
        ("소백산", "학가산", "봉덕산"),
        ("낙동강", "내성천"),
        ("예천상설시장", "용궁시장"),
        ("예천곤충축제", "예천삼강주막나루터축제"),
        (),
        (("소백산", RE_SOBAEKSAN), ("낙동강", RE_NAKDONGGANG)),
    ),
    # --- 경남 5 ---
    RegionRecountRule(
        "경남", "김해시",
        "김해시 문화관광", "https://tour.gimhae.go.kr/",
        ("봉하마을", "수로왕릉", "대성동고분군", "클레이아크김해미술관", "김해가야테마파크", "화포천습지"),
        ("신어산", "무척산", "분성산"),
        ("낙동강", "화포천", "해반천"),
        ("김해동상시장", "김해삼방시장", "진영전통시장"),
        ("가야문화축제", "진영단감축제"),
        (),
        (("낙동강", RE_NAKDONGGANG),),
    ),
    RegionRecountRule(
        "경남", "양산시",
        "양산시 문화관광", "https://www.yangsan.go.kr/tour/main.do",
        ("통도사", "내원사", "황산공원", "법기수원지", "임경대", "홍룡폭포", "배내골"),
        ("천성산", "영축산", "신불산", "오봉산"),
        ("낙동강", "양산천"),
        ("양산남부시장", "덕계종합시장"),
        ("양산삽량문화축전", "원동매화축제"),
        (),
        (("낙동강", RE_NAKDONGGANG),),
    ),
    RegionRecountRule(
        "경남", "의령군",
        "의령군청 누리집", "https://www.uiryeong.go.kr/",
        ("충익사·의병박물관", "정암진·솥바위", "호암생가", "일붕사", "탑바위", "구름다리"),
        ("자굴산", "한우산"),
        ("낙동강", "남강"),
        ("의령전통시장", "부림시장"),
        ("의령홍의장군축제", "리치리치페스티벌"),
        (),
        (("낙동강", RE_NAKDONGGANG), ("남강", RE_NAMGANG)),
    ),
    RegionRecountRule(
        "경남", "함안군",
        "함안군청 누리집", "https://www.haman.go.kr/",
        ("말이산 고분군", "무진정", "악양생태공원", "입곡군립공원", "연꽃테마파크"),
        ("여항산", "서북산"),
        ("남강", "낙동강"),
        ("함안가야시장", "군북시장"),
        ("함안낙화놀이", "아라가야문화제"),
        (),
        (("낙동강", RE_NAKDONGGANG), ("남강", RE_NAMGANG)),
    ),
    RegionRecountRule(
        "경남", "산청군",
        "산청군 문화관광", "https://www.sancheong.go.kr/tour/index.do",
        ("동의보감촌", "남사예담촌", "지리산 중산리·로타리 대피소", "구형왕릉", "남명조식유적지", "정취암"),
        ("지리산", "황매산", "웅석봉"),
        ("경호강", "덕천강"),
        ("산청전통시장", "단성시장"),
        ("산청한방약초축제", "황매산철쭉제"),
        (("중산리·로타리 대피소", _p(r"중산리에서\s*로타리\s*대피소|로타리\s*대피소")),),
        (("지리산", RE_JIRISAN),),
    ),
)

RULES_BY_KEY: dict[tuple[str, str], RegionRecountRule] = {
    (r.sido, r.name): r for r in RULES
}
assert len(RULES) == len(RULES_BY_KEY) == 58


@dataclass
class RegionRecountResult:
    outcome: str  # "silent" | "landmark_only" | "shared_geo"
    exclusive_count: int
    exclusive_dom_count: int
    exclusive_names: tuple[str, ...]
    exclusive_question_models: dict[str, int]
    exclusive_by_model: dict[str, int]
    shared_geo_count: int
    shared_geo_dom_count: int
    shared_geo_names: tuple[str, ...]


def evaluate_region_recount(
    rule: RegionRecountRule,
    answers: list[tuple[str, str, str, str]],  # (qslug, cls, model_id, text)
) -> RegionRecountResult:
    excl_total = 0
    excl_dom = 0
    excl_names_seen: list[str] = []
    excl_q_models: collections.Counter[str] = collections.Counter()
    excl_by_model: collections.Counter[str] = collections.Counter()

    shared_total = 0
    shared_dom = 0
    shared_names_seen: list[str] = []

    for qslug, cls, mid, text in answers:
        matched_excl = [
            label for label, pat in rule.exclusive_patterns if pat.search(text)
        ]
        if matched_excl:
            excl_total += 1
            if cls == "domestic":
                excl_dom += 1
            excl_q_models[qslug] += 1
            excl_by_model[mid] += 1
            for lb in matched_excl:
                if lb not in excl_names_seen:
                    excl_names_seen.append(lb)

        matched_shared = [
            label for label, pat in rule.shared_geo_patterns if pat.search(text)
        ]
        if matched_shared:
            shared_total += 1
            if cls == "domestic":
                shared_dom += 1
            for lb in matched_shared:
                if lb not in shared_names_seen:
                    shared_names_seen.append(lb)

    if excl_total > 0:
        outcome = "landmark_only"
    elif shared_total > 0:
        outcome = "shared_geo"
    else:
        outcome = "silent"

    return RegionRecountResult(
        outcome=outcome,
        exclusive_count=excl_total,
        exclusive_dom_count=excl_dom,
        exclusive_names=tuple(excl_names_seen),
        exclusive_question_models=dict(excl_q_models),
        exclusive_by_model=dict(excl_by_model),
        shared_geo_count=shared_total,
        shared_geo_dom_count=shared_dom,
        shared_geo_names=tuple(shared_names_seen),
    )


def run_tests() -> None:
    # 1. 규칙 수 및 출처 URL 검증
    assert len(RULES) == 58
    for r in RULES:
        assert r.source_url.startswith("https://")
        assert r.attractions and r.mountains and r.rivers and r.markets and r.festivals

    # 2. 금강·한강·남강·갓바위·이월드 등 경계/오일치 회귀 시험
    assert RE_GEUMGANG.search("낙화암에서 바라보는 금강 풍경")
    assert not RE_GEUMGANG.search("호남의 소금강")
    assert not RE_GEUMGANG.search("거제 해금강")
    assert not RE_GEUMGANG.search("설악산 금강굴")
    assert not RE_HANGANG.search("가평 북한강 뷰")
    assert not RE_HANGANG.search("단양 남한강")
    assert RE_HANGANG.search("여의도 한강공원")

    # 3. 3분류 판정 동작 시험
    sample_answers = [
        ("q1", "domestic", "m1", "인천 영흥도 노가리해변이 조용합니다."),
        ("q2", "domestic", "m2", "선재도 카페도 추천합니다."),
    ]
    res_ongjin = evaluate_region_recount(RULES_BY_KEY[("인천", "옹진군")], sample_answers)
    assert res_ongjin.outcome == "landmark_only"
    assert res_ongjin.exclusive_count == 2
    assert set(res_ongjin.exclusive_names) == {"영흥도", "노가리해변", "선재도"}

    res_gyeryong = evaluate_region_recount(
        RULES_BY_KEY[("충남", "계룡시")],
        [("q1", "domestic", "m1", "계룡산 장군봉 눈꽃 산행")],
    )
    assert res_gyeryong.outcome == "shared_geo"
    assert res_gyeryong.shared_geo_names == ("계룡산",)

    res_pyeongtaek = evaluate_region_recount(
        RULES_BY_KEY[("경기", "평택시")],
        [("q1", "domestic", "m1", "독대 안중근 전시")],
    )
    assert res_pyeongtaek.outcome == "silent"
    assert res_pyeongtaek.exclusive_count == 0
    assert res_pyeongtaek.shared_geo_count == 0
    print("landmark_recount 내장 시험: 통과")


if __name__ == "__main__":
    run_tests()
