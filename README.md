# 말 없는 마을

> AI에게 여행지를 물었을 때 **지역 이름이 나오지 않은 시군구**를 픽셀 전국 지도로 찾아 보여 주고, 지도 검색과 공유 카드로 이어 주는 웹 서비스입니다.
>
> **출처: GenRank.com**

---

## 1. 작품 소개

여행을 계획하며 AI에게 국내 여행지를 물으면 매번 비슷한 유명 도시가 반복해서 등장합니다. **「말 없는 마을」**은 반대로 **"이번 조사 질문과 기간 안에서 AI 여행 답변에 지역 이름과 대표 관광지·산·강 모두 나오지 않은 시군구"**에 빛을 비춥니다.

- **핵심 관점**: AI 언급 횟수와 순위는 여행지의 품질·인기·판매 순위가 아닙니다. 아직 AI 답변에서 조용한 지역을 편견 없이 발견하고, 실제 지도 검색으로 이어 주는 탐색 도구입니다.
- **오인·과장 방지 설계**:
  - 모든 `"0회 언급"` 표기에 **조사 질문 수(국내 46개/전체 60개) · 조사 기간(`2026.12.20~2026.12.26`) · AI 모델 수(`6종`)**를 함께 적고, 무엇을 셌는지 첫 화면에 한 줄로 설명합니다.
  - 시군구 이름 없이 **그 지역에만 속하는 관광지 이름으로만 언급된 곳(`11곳`)**은 `0회`에서 빼고 **`관광지로만 언급`**으로 구분해 표시합니다.
  - 동명이인·일반 낱말 겹침(`34곳`)과 여러 지역에 걸친 산·강이 답변에 나온 곳(`34곳`)을 합친 **`68곳`**은 `0회`로 단정하지 않고 **`판정 보류`**로 분리합니다.
  - 근거 없는 주말 코스를 임의로 만들어 내지 않고, 확인된 **카카오맵 · 네이버 지도 검색 링크**를 제공합니다.
  - 광역시·특별시 자치구(`69곳`)는 답변에서 `'서울'`·`'부산'`처럼 상위 시 이름으로 묶이는 경우가 많아, 첫 화면 대표 수치(`9곳`)와 `조용한 마을 만나기` 버튼은 **시·군(`160곳`)**을 우선합니다.
- **화면 구성 (4개 라우트 + 서버 이미지 2개)**:
  - `/`: `16×23` 전국 229개 시군구 픽셀 타일 지도, 6개 상태 색+도형 이중 부호화, 시·도 17개 표준 필터, 검색, 목록 보기, `조용한 마을 만나기`
  - `/region/[sigunguSlug]`: 시군구별 조사 근거, AI 모델 6종별 언급 현황, 관련 질문 목록(답변 원문 미포함), 카카오맵·네이버 지도 검색 링크
  - `/card/[sigunguSlug]`: 세로 `1080×1350` / 가로 OG `1200×630` 공유 카드 미리보기, 브라우저 Canvas PNG 저장, 링크·근거 문구 복사
  - `/data`: 국내/해외 질문 분류 기준, 6개 상태 판정 기준, 58곳 관광지·산·강 재집계 규칙, 지도 좌표 출처·기준일, 한계·미확인 항목, AI 도구 사용 범위 안내
  - `/api/og/[sigunguSlug]` · `/api/card/[sigunguSlug]`: `next/og` + `Galmuri11` 기반 서버 PNG 렌더링

---

## 2. 조사 범위 및 데이터 수치 (`출처: GenRank.com`)

| 항목 | 값 |
|---|---|
| **조사 기간** | **`2026.12.20~2026.12.26`** (주간 `2026-12-20`, 방법론 버전 `7.2`) |
| **대상 AI 모델** | **`6종`** (`GPT-6 Luna`, `Naver AI Briefing`, `Claude Haiku 5.5`, `Gemini 3.5 Flash-Lite`, `Google AI Overviews`, `Naver AI Tab`) |
| **조사 질문 수** | **전체 `60개`** (`국내·범위미지정 46개` · `해외·세계 14개`) |
| **유효 답변 수** | **`360 / 360건`** (국내 질문 기준 `276건`) |
| **전국 시군구 대조** | **총 `229곳`** (`시·군 160곳`: 시 76 · 군 82 · 제주 행정시 2 / `자치구 69곳`) |
| **지역명 언급 (`> 0회`)** | **`137곳`** (`가끔 1~5회 93곳` · `자주 6회 이상 44곳`, 국내 46개만 재집계해도 동일) |
| **관광지로만 언급 (`landmark_only`)** | **`11곳`** (`시·군 4곳` · `자치구 7곳`, 지역명 `0회`이나 단독 귀속 관광지 언급 확인) |
| **확정 `0회` (`silent`)** | **`13곳`** (`시·군 9곳`: 시 5 · 군 4 / `자치구 4곳`) |
| **판정 보류 (`insufficient_data`)** | **`68곳`** (`시·군 41곳` · `자치구 27곳` — 이름 겹침 `34곳` + 여러 지역 산·강 겹침 `34곳`) |
| **조사 질문 없음 (`no_question`)** | **`0곳`** |

---

## 3. GenRank.com API 활용 방식

이 앱은 화면 스크래핑을 하지 않으며, 브라우저나 방문자 요청마다 외부 API를 호출하지 않습니다. **로컬 수집 CLI([tools/collect-genrank.mjs](tools/collect-genrank.mjs))가 공식 REST API v2(`https://www.genrank.com/api/v2/*`)를 호출**한 뒤, 집계 결과만 정적 JSON([src/data/live-dataset.json](src/data/live-dataset.json))으로 앱에 연결합니다.

1. **`GET /runs?language=ko&scope=...`**: 완료된 최신 측정 주차(`2026-12-20`) 확인
2. **`GET /models?language=ko&scope=national`**: 집계 대상 AI 모델 6종 및 가중치 확인
3. **`GET /methodology?language=ko`**: 방법론 버전(`7.2`) 확인
4. **`GET /regions?language=ko`**: GenRank 지역 페이지 게시 여부(`67곳`) 및 2026년 7월 행정구역 개편 반영 여부(`false`) 확인
5. **`GET /categories?language=ko&q=...` · `GET /categories/{key}/questions`**: 여행·문화·숙박 카테고리 활성 질문 60개 탐색
6. **`GET /questions/results?slugs=...&language=ko`**: 질문별 AI 응답(`response_text`) 수집 → [tools/match_nationwide.py](tools/match_nationwide.py)로 229개 시군구 이름 언급 집계 + [tools/landmark_recount.py](tools/landmark_recount.py)로 기존 `0회` 후보 `58곳` 관광지·산·강·시장·축제 재대조 뒤 응답 원문·인용 URL·API 키는 제외하고 [tools/build-live-dataset.py](tools/build-live-dataset.py)로 집계 JSON 생성

- **보안·약관 가드**:
  - `https://www.genrank.com/api/v2/*` 외 호스트 차단 및 `redirect: "manual"`로 3xx 이동 차단([tools/genrank-http.mjs](tools/genrank-http.mjs))
  - 분당·일일·월간 한도 및 `429 Retry-After` 준수, 체크포인트 기반 이어 받기([tools/collector-core.mjs](tools/collector-core.mjs))
  - 원천 답변 원문(`response_text`) 및 전체 인덱스 재배포 금지, `출처: GenRank.com` 상시 표기([src/lib/expression-guard.ts](src/lib/expression-guard.ts))

---

## 4. 실행 방법

```bash
# 1. 의존성 설치
npm install

# 2. 개발 서버 실행 (기본값 DATA_MODE=live, http://localhost:3045)
npm run dev

# (선택) 예시 데이터 모드로 확인
DATA_MODE=sample npm run dev
```

테스트, 타입 검사, 프로덕션 빌드 및 실행:

```bash
npm test
npm run typecheck
npm run build
npm start
```

### 데이터 수집 및 집계 재생성 (선택)

저장소에는 이미 집계된 [src/data/live-dataset.json](src/data/live-dataset.json)이 포함되어 있어 **API 키 없이도 바로 실행·빌드**할 수 있습니다. 데이터를 새로 수집·집계할 때만 아래 명령을 사용합니다.

```bash
# 가짜 응답 시험 모드 (네트워크 요청 0건)
node tools/collect-genrank.mjs --test

# 실제 수집 (환경변수 GENRANK_API_KEY, .env.local 또는 터미널 숨김 입력)
node tools/collect-genrank.mjs

# 전국 229개 시군구 매칭 규칙, 관광지 재집계 시험 및 집계 JSON 재생성
python3 tools/match_nationwide.py
python3 tools/landmark_recount.py
python3 tools/build-live-dataset.py
```

---

## 5. 환경 변수 안내

**실제 키 값이나 비밀 파일은 저장소에 포함하지 않습니다.** API 키는 브라우저 번들에 노출되지 않도록 `NEXT_PUBLIC_` 접두사를 쓰지 않습니다.

| 변수 이름 | 필수 여부 | 용도 |
|---|---|---|
| `DATA_MODE` | 선택 | `live` (기본값) 또는 `sample` (가상 예시 데이터 모드) |
| `GENRANK_API_KEY` | 수집 시에만 | [tools/collect-genrank.mjs](tools/collect-genrank.mjs) 실행 시 GenRank API v2 인증용 (앱 런타임·브라우저 미사용) |
| `SITE_URL` | 선택 | 배포 도메인 기준 `metadataBase`, `sitemap.xml`, `robots.txt` 생성용 |
| `GENRANK_KEY_FILE` | 선택 | 기본 `.env.local`/`.env` 외 별도 키 파일 경로를 지정할 때 사용 |
| `QA_PORT` · `QA_DATA_MODE` · `QA_OUT_DIR` · `QA_TEMP_DIR` | 선택 | [qa/verify-screens.mjs](qa/verify-screens.mjs) 실행 포트·모드·출력 경로 지정 |
| `PLAYWRIGHT_CORE_PATH` · `CHROMIUM_EXECUTABLE_PATH` | 선택 | [qa/verify-screens.mjs](qa/verify-screens.mjs)용 Playwright 및 브라우저 실행 경로 |

---

## 6. 사용한 AI 도구와 사용 범위

- **사용한 AI 도구**: Claude Code, Gemini
- **AI 사용 범위**:
  - Next.js App Router 화면·반응형 CSS·공유 카드/OG 렌더링 구현 보조
  - GenRank API v2 안전 수집기([tools/collect-genrank.mjs](tools/collect-genrank.mjs)) 및 집계 변환 스크립트([tools/build-live-dataset.py](tools/build-live-dataset.py)) 작성 보조
  - 단위 테스트([tests/](tests)) 및 문서 초안 작성 보조
  - *(참고: 웹 앱 런타임에서는 외부 AI를 호출해 추천 코스나 문장을 생성하지 않습니다.)*
- **사람 검수 범위**:
  - 전국 229개 시군구 대조 규칙 작성, 언급 1~10회(123곳) 전수 문맥 판정 및 11회 이상(20곳) 형태 점검, 오집계(산·봉·루·강·호·일반 낱말 등) 제외
  - 기존 확정 `0회` `58곳` 전수 대표 관광지·산·강·시장·축제 목록(공공 출처 확인) 작성 및 원본 답변 `360건` 재집계로 `관광지로만 언급 11곳`, `공유 산·강 보류 34곳`, `최종 확정 0회 13곳(시·군 9 · 자치구 4)` 검수
  - 질문 60개 국내/해외 분류(`46 / 14`) 및 국내 전용 재집계 일치 검증
  - 표현 규칙(질문 수·기간 병기, 순위 오해 방지, `출처: GenRank.com`), 외부 지도 링크 실측 확인, 최종 배포·제출 검수
  - 결과물에 대한 최종 책임은 제작자에게 있습니다.

---

## 7. 기타 기준 및 라이선스 안내

- **지도 좌표 기준**: `16×23` 권역 배치 타일 카토그램([src/data/sigungu-grid-live.json](src/data/sigungu-grid-live.json), 기준일 `2026-12-23`)이며 실제 지리 경계·GPS 좌표가 아닙니다.
- **미확정 행정구역**: 2026년 7월 시행 행정구역 개편(전남광주통합특별시, 인천 제물포구·영종구·검단구)은 GenRank `/regions` 미반영(`false`) 상태이므로 기존 229개 시군구 체계를 유지합니다.
- **폰트 라이선스**: 제목·수치 픽셀 폰트로 [`galmuri`](https://galmuri.quiple.dev) (`Galmuri11`, SIL Open Font License 1.1)를 사용합니다.
- **데이터 출처**: **출처: GenRank.com** (`https://www.genrank.com/api/v2/docs.md`).
