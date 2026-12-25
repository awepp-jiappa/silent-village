/**
 * 시험 모드(--test) 전용 가짜 GenRank API v2 응답 픽스처.
 * - 실제 네트워크 호출 없이 T1~T7 전 과정을 끝까지 검증한다.
 * - 모든 지역명·질문은 실제 지자체와 혼동되지 않는 가상/시험용 데이터다.
 */

const TEST_REGIONS = [
  { id: "r-sido-gw", slug: "test-gw", level: "sido", parent_id: null, name_ko: "테스트강원도", name_en: "Test Gangwon", name_ja: null, aliases: ["테스트강원"], leaves: [] },
  { id: "r-sido-gn", slug: "test-gn", level: "sido", parent_id: null, name_ko: "테스트경남도", name_en: "Test Gyeongnam", name_ja: null, aliases: ["테스트경남"], leaves: [] },
  { id: "r-sido-jn", slug: "test-jn", level: "sido", parent_id: null, name_ko: "테스트전남광주", name_en: "Test Jeonnam", name_ja: null, aliases: [], leaves: [] },
  {
    id: "r-1",
    slug: "test-gw-sangol",
    level: "sigungu",
    parent_id: "r-sido-gw",
    name_ko: "가상산골군",
    name_en: "Test Sangol",
    name_ja: null,
    aliases: [],
    leaves: [{ key: "places-travel", published: false, weeks_measured: 0 }],
  },
  {
    id: "r-2",
    slug: "test-gw-solbaram",
    level: "sigungu",
    parent_id: "r-sido-gw",
    name_ko: "가상솔바람시",
    name_en: "Test Solbaram",
    name_ja: null,
    aliases: [],
    leaves: [{ key: "places-travel", published: true, weeks_measured: 4 }],
  },
  {
    id: "r-3",
    slug: "test-gw-goseong",
    level: "sigungu",
    parent_id: "r-sido-gw",
    name_ko: "가상고성군",
    name_en: "Test GW Goseong",
    name_ja: null,
    aliases: [],
    leaves: [{ key: "places-travel", published: true, weeks_measured: 4 }],
  },
  {
    id: "r-4",
    slug: "test-gn-goseong",
    level: "sigungu",
    parent_id: "r-sido-gn",
    name_ko: "가상고성군",
    name_en: "Test GN Goseong",
    name_ja: null,
    aliases: [],
    leaves: [{ key: "places-travel", published: false, weeks_measured: 1 }],
  },
  {
    id: "r-5",
    slug: "test-jn-deulnyeok",
    level: "sigungu",
    parent_id: "r-sido-jn",
    name_ko: "가상들녘군",
    name_en: "Test Deulnyeok",
    name_ja: null,
    aliases: [],
    leaves: [],
  },
  {
    id: "r-6",
    slug: "test-jn-bada",
    level: "sigungu",
    parent_id: "r-sido-jn",
    name_ko: "가상바다시",
    name_en: "Test Bada",
    name_ja: null,
    aliases: [],
    leaves: [{ key: "places-travel", published: true, weeks_measured: 3 }],
  },
];

const TEST_CATEGORIES = [
  {
    key: "test-domestic-travel",
    name_ko: "[시험] 국내 여행",
    geo_mode: "national",
    parent_key: null,
    questions: 3,
    regional_questions: 0,
    brands: 0,
    match: "name",
  },
  {
    key: "test-weekend-outing",
    name_ko: "[시험] 주말 나들이",
    geo_mode: "national",
    parent_key: null,
    questions: 2,
    regional_questions: 1,
    brands: 0,
    match: "name",
  },
];

const TEST_QUESTIONS_BY_CAT = {
  "test-domestic-travel": [
    { id: "q-1", slug: "test-q-weekend-1", text: "[시험] 조용한 국내 주말 여행지", intent: "discovery", topic: "travel", region_id: null, status: "active", first_measured_week: "2026-11-29", weeks_measured: 4, gate: { published: true } },
    { id: "q-2", slug: "test-q-winter-2", text: "[시험] 겨울 1박 2일 국내 코스", intent: "discovery", topic: "travel", region_id: null, status: "active", first_measured_week: "2026-11-29", weeks_measured: 4, gate: { published: true } },
    { id: "q-3", slug: "test-q-retired-3", text: "[시험] 종료된 질문", intent: "discovery", topic: "travel", region_id: null, status: "retired", first_measured_week: "2026-10-04", weeks_measured: 2, gate: { published: false } },
  ],
  "test-weekend-outing": [
    { id: "q-4", slug: "test-q-drive-4", text: "[시험] 주말 해안 드라이브", intent: "discovery", topic: "outing", region_id: null, status: "active", first_measured_week: "2026-12-06", weeks_measured: 3, gate: { published: true } },
    { id: "q-5", slug: "test-q-local-5", text: "[시험] 지역 명소 당일치기", intent: "discovery", topic: "outing", region_id: "r-2", status: "active", first_measured_week: "2026-12-06", weeks_measured: 3, gate: { published: true } },
  ],
};

/** @param {string} slug @param {string} weekStart */
function buildMockQuestionResult(slug, weekStart) {
  if (slug === "test-q-weekend-1") {
    return {
      question: { slug, text: "[시험] 조용한 국내 주말 여행지" },
      week_start: weekStart,
      methodology_version: "2.13.1-test",
      models: ["test/model-a", "test/model-b"],
      responses: [
        {
          model_id: "test/model-a",
          measured_at: "2026-12-20T01:00:00Z",
          week_start: weekStart,
          response_text: "테스트강원도 가상고성군과 가상솔바람시를 추천합니다.",
          entities: [{ id: "r-2", slug: "test-gw-solbaram", name: "가상솔바람시", rank: 1, role: "place" }],
          citations: [],
          status: "ok",
        },
        {
          model_id: "test/model-b",
          measured_at: "2026-12-20T01:01:00Z",
          week_start: weekStart,
          response_text: "단서 없는 가상고성군 여행을 떠올릴 수 있습니다.",
          entities: [],
          citations: [],
          status: "ok",
        },
      ],
      cells_4w: [],
      entities: [],
    };
  }

  if (slug === "test-q-winter-2") {
    return {
      question: { slug, text: "[시험] 겨울 1박 2일 국내 코스" },
      week_start: weekStart,
      methodology_version: "2.13.1-test",
      models: ["test/model-a", "test/model-b"],
      responses: [
        {
          model_id: "test/model-a",
          measured_at: "2026-12-20T01:02:00Z",
          week_start: weekStart,
          response_text: "가상바다시 해안 코스를 추천합니다.",
          entities: [],
          citations: [],
          status: "ok",
        },
        {
          model_id: "test/model-b",
          measured_at: "2026-12-20T01:03:00Z",
          week_start: weekStart,
          response_text: "",
          entities: [],
          citations: [],
          status: "empty",
        },
      ],
      cells_4w: [],
      entities: [],
    };
  }

  return {
    question: { slug, text: "[시험] 기타 질문" },
    week_start: weekStart,
    methodology_version: "2.13.1-test",
    models: ["test/model-a", "test/model-b"],
    responses: [
      {
        model_id: "test/model-a",
        measured_at: "2026-12-20T01:04:00Z",
        week_start: weekStart,
        response_text: "가상솔바람시 숲길 산책을 추천합니다.",
        entities: [],
        citations: [],
        status: "ok",
      },
      {
        model_id: "test/model-b",
        measured_at: "2026-12-20T01:05:00Z",
        week_start: weekStart,
        response_text: null,
        entities: [],
        citations: [],
        status: "failed",
      },
    ],
    cells_4w: [],
    entities: [],
  };
}

/**
 * 실제 네트워크를 전혀 쓰지 않는 가짜 fetch 구현체를 생성한다.
 * @returns {typeof fetch}
 */
export function createMockGenrankFetch() {
  let rateRemaining = 30;
  let quotaRemaining = 1000;
  const monthRemaining = 10000;

  /** @param {unknown} body @param {number} status @param {Record<string, string>} extraHeaders */
  const jsonResponse = (body, status = 200, extraHeaders = {}) => {
    const headers = new Headers({
      "Content-Type": "application/json",
      "X-RateLimit-Limit": "30",
      "X-RateLimit-Remaining": String(Math.max(0, rateRemaining)),
      "X-RateLimit-Reset": "2026-12-23T18:00:00Z",
      "X-Quota-Limit": "1000",
      "X-Quota-Remaining": String(Math.max(0, quotaRemaining)),
      "X-Quota-Month-Limit": "10000",
      "X-Quota-Month-Remaining": String(monthRemaining),
      ...extraHeaders,
    });
    return new Response(body === null ? null : JSON.stringify(body), { status, headers });
  };

  return /** @type {typeof fetch} */ (async (rawUrl, init) => {
    const url = new URL(String(rawUrl));
    const path = url.pathname.replace(/^\/api\/v2/, "");
    rateRemaining -= 1;

    if (path === "/runs") {
      return jsonResponse({
        runs: [
          {
            week_start: "2026-12-13",
            status: "completed",
            completed_at: "2026-12-13T12:00:00Z",
            questions_total: 4,
            questions_completed: 4,
          },
          {
            week_start: "2026-12-20",
            status: "running",
            completed_at: null,
            questions_total: 4,
            questions_completed: 2,
          },
        ],
      });
    }

    if (path === "/models") {
      return jsonResponse({
        models: [
          { model_id: "test/model-a", name: "시험 AI A", provider: "test", weight: 0.5, effective_from: "2026-11-01", web_search: true, collection: "api" },
          { model_id: "test/model-b", name: "시험 AI B", provider: "test", weight: 0.5, effective_from: "2026-11-01", web_search: false, collection: "api" },
        ],
        retired: [],
      });
    }

    if (path === "/methodology") {
      return jsonResponse({
        current: { version: "2.13.1-test", effective_from: "2026-12-01" },
        next: null,
        changelog: [],
        publish_gate: { min_entities: 1 },
        url: "https://www.genrank.com/api/v2/docs.md",
      });
    }

    if (path === "/regions") {
      return jsonResponse({ regions: TEST_REGIONS });
    }

    if (path === "/categories") {
      const q = url.searchParams.get("q") ?? "";
      const filtered =
        q === "여행" || q === "관광"
          ? [TEST_CATEGORIES[0]]
          : q === "주말" || q === "나들이"
            ? [TEST_CATEGORIES[1]]
            : [];
      return jsonResponse({ categories: filtered });
    }

    const catQuestionsMatch = path.match(/^\/categories\/([^/]+)\/questions$/);
    if (catQuestionsMatch) {
      const key = decodeURIComponent(catQuestionsMatch[1]);
      const all = TEST_QUESTIONS_BY_CAT[/** @type {keyof typeof TEST_QUESTIONS_BY_CAT} */ (key)] ?? [];
      const offset = Number(url.searchParams.get("offset") ?? "0");
      const limit = Number(url.searchParams.get("limit") ?? "200");
      return jsonResponse({
        questions: all.slice(offset, offset + limit),
        total: all.length,
      });
    }

    if (path === "/questions/results") {
      const slugs = (url.searchParams.get("slugs") ?? "")
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const updatedSince = url.searchParams.get("updated_since");
      if (updatedSince && updatedSince.startsWith("2099-")) {
        return jsonResponse({ results: [], missing: [], unchanged: slugs });
      }
      quotaRemaining -= slugs.length;
      return jsonResponse({
        results: slugs.map((slug) => buildMockQuestionResult(slug, "2026-12-13")),
        missing: [],
        unchanged: [],
      });
    }

    const singleMatch = path.match(/^\/questions\/([^/]+)\/results$/);
    if (singleMatch) {
      const slug = decodeURIComponent(singleMatch[1]);
      const week = url.searchParams.get("week") ?? "2026-12-06";
      const etag = '"test-etag-w1"';
      const reqHeaders = new Headers(init?.headers);
      if (reqHeaders.get("If-None-Match") === etag) {
        return jsonResponse(null, 304, { ETag: etag });
      }
      quotaRemaining -= 1;
      return jsonResponse(buildMockQuestionResult(slug, week), 200, { ETag: etag });
    }

    return jsonResponse({ error: "not_found" }, 404);
  });
}
