import { execFileSync } from "node:child_process";
import { EventEmitter } from "node:events";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterAll, describe, expect, it } from "vitest";
import { runCollector } from "../tools/collector-core.mjs";
import {
  HARD_MAX_PER_MINUTE,
  HARD_MAX_PER_RUN,
  RequestBudget,
  SecretLeakError,
  UrlGuardError,
  assertGenrankApiUrl,
  assertNoSecretLeak,
  redactSecret,
  secureGenrankGet,
} from "../tools/genrank-http.mjs";
import { inspectSchemaMismatch } from "../tools/genrank-schema.mjs";
import { assertNoSecretCliArgs, readHiddenKey } from "../tools/hidden-input.mjs";
import { createMockGenrankFetch } from "../tools/mock-fixtures.mjs";
import {
  buildMatcherIndex,
  buildSigunguCatalog,
  detectSigunguMentionsInResponse,
} from "../tools/sigungu-matcher.mjs";

const tempDirs: string[] = [];
function makeTempDir(prefix: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}

afterAll(() => {
  for (const dir of tempDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe("키 보호 및 숨김 입력", () => {
  it("readHiddenKey 는 키를 출력에 에코하지 않고 백스페이스·붙여넣기를 처리한다", async () => {
    const fakeInput = Object.assign(new EventEmitter(), {
      isTTY: true,
      isRaw: false,
      setRawMode(flag: boolean) {
        this.isRaw = flag;
      },
      resume() {},
      pause() {},
    });
    const written: string[] = [];
    const fakeOutput = {
      write(chunk: string) {
        written.push(chunk);
        return true;
      },
    };

    const secret = "MY_SUPER_SECRET_VALUE_987";
    const promise = readHiddenKey({
      input: fakeInput as unknown as NodeJS.ReadStream,
      output: fakeOutput as unknown as NodeJS.WriteStream,
      prompt: "키 입력: ",
    });

    fakeInput.emit("data", Buffer.from("MY_SUPER_SECREX\u007fT_VALUE_987\r"));
    const result = await promise;

    expect(result).toBe(secret);
    expect(written.join("")).toBe("키 입력: \n");
    expect(written.join("")).not.toContain(secret);
    expect(fakeInput.isRaw).toBe(false);
  });

  it("readHiddenKey 는 비대화형 stdin(파이프 등)을 거부한다", async () => {
    const fakeInput = Object.assign(new EventEmitter(), { isTTY: false });
    await expect(
      readHiddenKey({
        input: fakeInput as unknown as NodeJS.ReadStream,
        output: { write: () => true } as unknown as NodeJS.WriteStream,
      }),
    ).rejects.toThrow(/대화형 터미널/);
  });

  it("명령줄 인자로 키나 비밀값 파일 경로를 넘기면 인자 값 노출 없이 거부한다", () => {
    const fakeKey = "TOKEN_SHOULD_NOT_ECHO_443322";
    expect(() => assertNoSecretCliArgs([`--key=${fakeKey}`])).toThrow();
    expect(() => assertNoSecretCliArgs(["--api-key", fakeKey])).toThrow();
    expect(() => assertNoSecretCliArgs(["-k", fakeKey])).toThrow();
    expect(() => assertNoSecretCliArgs(["--env-file", ".env.local"])).toThrow();
    expect(() => assertNoSecretCliArgs(["--token", fakeKey])).toThrow();
    try {
      assertNoSecretCliArgs([`--key=${fakeKey}`]);
    } catch (err) {
      expect(String(err)).not.toContain(fakeKey);
    }
    expect(() => assertNoSecretCliArgs(["--test", "--fresh"])).not.toThrow();
  });

  it("CLI 실행 시 잘못된 인자에 키를 넣어도 stderr에 키가 남지 않는다", () => {
    const cliPath = path.resolve(process.cwd(), "tools/collect-genrank.mjs");
    const fakeKey = "CLI_SECRET_NEVER_PRINT_5566";
    let caughtStderr = "";
    try {
      execFileSync(process.execPath, [cliPath, `--key=${fakeKey}`], {
        encoding: "utf8",
        stdio: "pipe",
      });
    } catch (err: unknown) {
      const execErr = err as { stderr?: string; status?: number };
      caughtStderr = execErr.stderr ?? "";
      expect(execErr.status).toBe(1);
    }
    expect(caughtStderr).not.toBe("");
    expect(caughtStderr).not.toContain(fakeKey);
  });

  it("redactSecret·assertNoSecretLeak 가 오류 메시지와 직렬화 JSON에서 키를 차단한다", () => {
    const secret = "UNIQUE_MEMORY_KEY_ABC123";
    const redacted = redactSecret(
      new Error(`요청 실패: ${secret} header Bearer other_tok`),
      secret,
    );
    expect(redacted).not.toContain(secret);
    expect(redacted).not.toContain("other_tok");
    expect(redacted).toContain("[REDACTED]");

    expect(() => assertNoSecretLeak(`{"x":"${secret}"}`, secret)).toThrow(SecretLeakError);
    expect(() => assertNoSecretLeak('{"h":"Bearer abc"}', secret)).toThrow(SecretLeakError);
    expect(() => assertNoSecretLeak('{"k":"ok_value"}', secret)).not.toThrow();
  });
});

describe("공식 HTTPS 주소 제한 및 리다이렉트 차단", () => {
  it("GenRank 공식 HTTPS API v2 주소만 통과시키고 나머지는 모두 차단한다", () => {
    expect(assertGenrankApiUrl("https://www.genrank.com/api/v2/runs?language=ko").hostname).toBe(
      "www.genrank.com",
    );

    const blocked = [
      "http://www.genrank.com/api/v2/runs",
      "https://genrank.com/api/v2/runs",
      "https://evil.example/api/v2/runs",
      "https://www.genrank.com.evil.example/api/v2/runs",
      "https://www.genrank.com:8443/api/v2/runs",
      "https://user:pass@www.genrank.com/api/v2/runs",
      "https://www.genrank.com/ko-kr/contest",
      "https://www.genrank.com/api/v2/../admin",
      "https://www.genrank.com/api/v2/%2e%2e/admin",
      "https://www.genrank.com/api/v2/runs#frag",
    ];
    for (const url of blocked) {
      expect(() => assertGenrankApiUrl(url), url).toThrow(UrlGuardError);
    }
  });

  it("secureGenrankGet 은 redirect: 'manual' 을 고정하고 3xx 이동 응답을 따라가지 않는다", async () => {
    let seenRedirect: RequestRedirect | undefined;
    let callCount = 0;

    const redirectFetch = (async (_url: string | URL | Request, init?: RequestInit) => {
      callCount += 1;
      seenRedirect = init?.redirect;
      return new Response(null, {
        status: 302,
        headers: { Location: "https://evil.example/steal" },
      });
    }) as typeof fetch;

    const res = await secureGenrankGet({
      url: "https://www.genrank.com/api/v2/runs?language=ko",
      apiKey: "DUMMY_KEY_FOR_REDIRECT_TEST",
      fetchImpl: redirectFetch,
    });

    expect(seenRedirect).toBe("manual");
    expect(callCount).toBe(1);
    expect(res.ok).toBe(false);
    expect(res.status).toBe(302);
    expect(res.stopReason).toBe("redirect_blocked");
    expect(res.errorNote).not.toContain("evil.example");
  });

  it("runCollector 는 다른 주소로 리다이렉트되면 즉시 중단하고 키를 보내지 않는다", async () => {
    const outDir = makeTempDir("sv-redirect-");
    const calls: string[] = [];
    const secret = "REDIRECT_TEST_SECRET_7788";

    const mockFetch = (async (rawUrl: string | URL | Request, init?: RequestInit) => {
      calls.push(String(rawUrl));
      expect(init?.redirect).toBe("manual");
      return new Response(null, {
        status: 307,
        headers: { Location: "https://other.example/api/v2/runs" },
      });
    }) as typeof fetch;

    const result = await runCollector({
      mode: "live",
      apiKey: secret,
      outputDir: outDir,
      fetchImpl: mockFetch,
      sleepFn: async () => {},
    });

    expect(calls).toHaveLength(1);
    expect(result.report.runInfo.stoppedEarly).toBe(true);
    expect(result.report.runInfo.stopReason).toBe("redirect_blocked");
    expect(result.report.statusCounts["307"]).toBe(1);

    const savedAggregate = fs.readFileSync(result.aggregatePath, "utf8");
    const savedState = fs.readFileSync(result.statePath, "utf8");
    expect(savedAggregate).not.toContain(secret);
    expect(savedState).not.toContain(secret);
    expect(savedAggregate).not.toContain("other.example");
  });

  it("네트워크 오류 메시지에 키가 섞여도 가려진 채 저장된다", async () => {
    const outDir = makeTempDir("sv-neterr-");
    const secret = "NETWORK_ERR_SECRET_112233";
    const failingFetch = (async () => {
      throw new Error(`connection dropped with key ${secret}`);
    }) as typeof fetch;

    const result = await runCollector({
      mode: "live",
      apiKey: secret,
      outputDir: outDir,
      fetchImpl: failingFetch,
      sleepFn: async () => {},
    });

    expect(result.report.runInfo.stopReason).toBe("network_error");
    expect(result.report.stepResults.T1.notes).not.toContain(secret);
    expect(result.report.stepResults.T1.notes).toContain("[REDACTED]");
    expect(fs.readFileSync(result.aggregatePath, "utf8")).not.toContain(secret);
    expect(fs.readFileSync(result.statePath, "utf8")).not.toContain(secret);
  });
});

describe("요청 수 상한 및 이어 받기", () => {
  it("RequestBudget 은 분당 20건·실행당 200건 상한을 초과하지 못하게 제한한다", async () => {
    const budget = new RequestBudget({ maxPerMinute: 99, maxPerRun: 999 });
    expect(budget.maxPerMinute).toBe(HARD_MAX_PER_MINUTE);
    expect(budget.maxPerRun).toBe(HARD_MAX_PER_RUN);

    let now = 0;
    const sleeps: number[] = [];
    const rateBudget = new RequestBudget({
      maxPerMinute: 20,
      maxPerRun: 25,
      nowFn: () => now,
      sleepFn: async (ms) => {
        sleeps.push(ms);
        now += ms;
      },
    });

    for (let i = 0; i < 21; i += 1) {
      expect(rateBudget.canRequestMore()).toBe(true);
      await rateBudget.waitForSlot();
    }
    expect(sleeps.length).toBe(1);
    expect(sleeps[0]).toBeGreaterThanOrEqual(60_000);
  });

  it("실행당 상한에 닿아 멈춘 뒤 다시 실행하면 완료 작업을 건너뛰고 이어서 마친다", async () => {
    const outDir = makeTempDir("sv-resume-");
    const secret = "RESUME_TEST_KEY_9900";
    const baseMock = createMockGenrankFetch();
    const seenPaths: string[] = [];

    const trackingFetch = (async (rawUrl: string | URL | Request, init?: RequestInit) => {
      const u = new URL(String(rawUrl));
      seenPaths.push(`${u.pathname}${u.search}`);
      return baseMock(rawUrl, init);
    }) as typeof fetch;

    // 1차 실행: 5건 상한으로 중단 (T1 4건 + T2 1건)
    const run1 = await runCollector({
      mode: "test",
      apiKey: secret,
      outputDir: outDir,
      maxPerRun: 5,
      fetchImpl: trackingFetch,
      sleepFn: async () => {},
    });

    expect(run1.report.runInfo.requestsThisRun).toBe(5);
    expect(run1.report.runInfo.stoppedEarly).toBe(true);
    expect(run1.report.runInfo.stopReason).toBe("run_cap");
    expect(run1.report.stepResults.T1.status).toBe("completed");
    expect(run1.report.stepResults.T2.status).toBe("completed");
    expect(run1.report.stepResults.T3.status).toBe("in_progress");

    const pathsAfterRun1 = seenPaths.length;

    // 2차 실행: 이어 받아 나머지 T3~T7 완료
    const run2 = await runCollector({
      mode: "test",
      apiKey: secret,
      outputDir: outDir,
      maxPerRun: 50,
      fetchImpl: trackingFetch,
      sleepFn: async () => {},
    });

    expect(run2.report.runInfo.stoppedEarly).toBe(false);
    expect(run2.report.runInfo.completedSteps).toEqual(["T1", "T2", "T3", "T4", "T5", "T6", "T7"]);
    expect(run2.report.runInfo.totalRequestsCumulative).toBe(
      run1.report.runInfo.requestsThisRun + run2.report.runInfo.requestsThisRun,
    );
    const secondRunPaths = seenPaths.slice(pathsAfterRun1);
    expect(secondRunPaths.some((p) => p.includes("/runs"))).toBe(false);
    expect(secondRunPaths.some((p) => p.includes("/regions"))).toBe(false);

    // 3차 실행: 이미 완료된 상태에서는 추가 호출 0건
    const run3 = await runCollector({
      mode: "test",
      apiKey: secret,
      outputDir: outDir,
      fetchImpl: trackingFetch,
      sleepFn: async () => {},
    });
    expect(run3.report.runInfo.requestsThisRun).toBe(0);
    expect(seenPaths.length).toBe(pathsAfterRun1 + secondRunPaths.length);
  });

  it("429 응답 또는 잔여 한도 0 헤더를 받으면 안전하게 멈추고 다음 실행에서 이어 받는다", async () => {
    const outDir = makeTempDir("sv-quota-");
    const secret = "QUOTA_STOP_SECRET_429";
    const baseMock = createMockGenrankFetch();
    let trigger429 = true;
    let callIdx = 0;

    const limitedFetch = (async (rawUrl: string | URL | Request, init?: RequestInit) => {
      callIdx += 1;
      if (trigger429 && callIdx === 3) {
        return new Response(JSON.stringify({ error: "too_many_requests" }), {
          status: 429,
          headers: {
            "Retry-After": "60",
            "X-RateLimit-Remaining": "0",
          },
        });
      }
      return baseMock(rawUrl, init);
    }) as typeof fetch;

    const run1 = await runCollector({
      mode: "test",
      apiKey: secret,
      outputDir: outDir,
      fetchImpl: limitedFetch,
      sleepFn: async () => {},
    });

    expect(run1.report.runInfo.stoppedEarly).toBe(true);
    expect(run1.report.runInfo.stopReason).toBe("rate_limited_429");
    expect(run1.report.limits.lastRetryAfter).toBe(60);
    expect(run1.report.statusCounts["429"]).toBe(1);

    trigger429 = false;
    const run2 = await runCollector({
      mode: "test",
      apiKey: secret,
      outputDir: outDir,
      fetchImpl: limitedFetch,
      sleepFn: async () => {},
    });

    expect(run2.report.runInfo.stoppedEarly).toBe(false);
    expect(run2.report.runInfo.completedSteps).toEqual(["T1", "T2", "T3", "T4", "T5", "T6", "T7"]);
    expect(run2.report.statusCounts["429"]).toBe(1);
    expect(run2.report.statusCounts["304"]).toBe(1);
  });

  it("일일 쿼터 잔여 0 헤더가 오면 즉시 멈추고 이어서 완료한다", async () => {
    const outDir = makeTempDir("sv-daily-quota-");
    const secret = "DAILY_QUOTA_SECRET_00";
    const baseMock = createMockGenrankFetch();
    let hitOnce = false;

    const zeroQuotaFetch = (async (rawUrl: string | URL | Request, init?: RequestInit) => {
      const res = await baseMock(rawUrl, init);
      if (!hitOnce && String(rawUrl).includes("/regions")) {
        hitOnce = true;
        const headers = new Headers(res.headers);
        headers.set("X-Quota-Remaining", "0");
        return new Response(await res.text(), { status: res.status, headers });
      }
      return res;
    }) as typeof fetch;

    const run1 = await runCollector({
      mode: "test",
      apiKey: secret,
      outputDir: outDir,
      fetchImpl: zeroQuotaFetch,
      sleepFn: async () => {},
    });
    expect(run1.report.runInfo.stoppedEarly).toBe(true);
    expect(run1.report.runInfo.stopReason).toBe("daily_quota_exhausted");
    expect(run1.report.stepResults.T2.status).toBe("completed");
    expect(run1.report.stepResults.T3.status).toBe("pending");

    const run2 = await runCollector({
      mode: "test",
      apiKey: secret,
      outputDir: outDir,
      fetchImpl: zeroQuotaFetch,
      sleepFn: async () => {},
    });
    expect(run2.report.runInfo.stoppedEarly).toBe(false);
    expect(run2.report.runInfo.completedSteps).toEqual(["T1", "T2", "T3", "T4", "T5", "T6", "T7"]);
  });
});

describe("스키마 불일치 기록 및 원문 미저장 검증", () => {
  it("문서와 실제 응답 형식이 다르면 값 없이 항목 이름과 자료형만 기록한다", () => {
    const payload = {
      regions: [
        {
          id: "r-1",
          slug: "test-a",
          level: "sigungu",
          parent_id: null,
          name_ko: "비밀값절대저장금지",
          name_en: 12345, // 기대: string | null
          name_ja: null,
          // aliases 누락
          leaves: [],
          new_extra_flag: true,
        },
      ],
      unexpected_root_secret: "RAW_VALUE_MUST_NOT_APPEAR",
    };

    const report = inspectSchemaMismatch("regions", payload);
    expect(report.hasMismatch).toBe(true);
    expect(report.missingFields.some((m) => m.field === "regions[].aliases")).toBe(true);
    expect(
      report.missingFields.some((m) => m.field === "regions[].name_en" && m.actualType === "number"),
    ).toBe(true);
    expect(
      report.unexpectedFields.some((u) => u.field === "unexpected_root_secret" && u.actualType === "string"),
    ).toBe(true);
    expect(
      report.unexpectedFields.some((u) => u.field === "regions[].new_extra_flag" && u.actualType === "boolean"),
    ).toBe(true);

    const serialized = JSON.stringify(report);
    expect(serialized).not.toContain("RAW_VALUE_MUST_NOT_APPEAR");
    expect(serialized).not.toContain("비밀값절대저장금지");
  });

  it("응답 형식이 예상과 달라도 중단 없이 T1~T7 을 완료하고 차이만 기록한다", async () => {
    const outDir = makeTempDir("sv-mismatch-");
    const secret = "MISMATCH_TEST_KEY_3344";
    const baseMock = createMockGenrankFetch();

    const driftedFetch = (async (rawUrl: string | URL | Request, init?: RequestInit) => {
      if (String(rawUrl).includes("/methodology")) {
        return new Response(
          JSON.stringify({
            current: { version: 3, effective_from: null },
            extra_note: "RAW_NOTE_MUST_NOT_BE_SAVED",
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }
      return baseMock(rawUrl, init);
    }) as typeof fetch;

    const result = await runCollector({
      mode: "test",
      apiKey: secret,
      outputDir: outDir,
      fetchImpl: driftedFetch,
      sleepFn: async () => {},
    });

    expect(result.report.runInfo.completedSteps).toEqual(["T1", "T2", "T3", "T4", "T5", "T6", "T7"]);
    const methMismatch = result.report.schemaMismatches.find((m) => m.endpoint === "methodology");
    expect(methMismatch).toBeDefined();
    expect(methMismatch?.unexpectedFields).toContainEqual({
      field: "extra_note",
      actualType: "string",
    });

    const aggregateText = fs.readFileSync(result.aggregatePath, "utf8");
    expect(aggregateText).not.toContain("RAW_NOTE_MUST_NOT_BE_SAVED");
    expect(aggregateText).not.toContain(secret);
  });
});

describe("시험 모드 통합 실행 및 동명이지역 집계", () => {
  it("시험 모드가 T1~T7 순서대로 끝까지 돌고 집계값만 JSON으로 저장한다", async () => {
    const outDir = makeTempDir("sv-full-");
    const secret = "FULL_TEST_DUMMY_KEY_0102";
    const order: string[] = [];
    const baseMock = createMockGenrankFetch();

    const recordingFetch = (async (rawUrl: string | URL | Request, init?: RequestInit) => {
      order.push(new URL(String(rawUrl)).pathname);
      return baseMock(rawUrl, init);
    }) as typeof fetch;

    const result = await runCollector({
      mode: "test",
      apiKey: secret,
      outputDir: outDir,
      fetchImpl: recordingFetch,
      sleepFn: async () => {},
    });

    // T1 -> T2 -> T3 -> T4 -> T5 -> T6 순서 검증
    expect(order[0]).toBe("/api/v2/runs");
    expect(order[1]).toBe("/api/v2/runs");
    expect(order[2]).toBe("/api/v2/models");
    expect(order[3]).toBe("/api/v2/methodology");
    expect(order[4]).toBe("/api/v2/regions");
    expect(order[5]).toBe("/api/v2/categories");
    expect(order.some((p) => p === "/api/v2/questions/results")).toBe(true);
    expect(order.some((p) => /^\/api\/v2\/questions\/[^/]+\/results$/.test(p))).toBe(true);

    const { report } = result;
    expect(report.isFakeData).toBe(true);
    expect(report.attribution).toBe("출처: GenRank.com");
    expect(report.runInfo.completedSteps).toEqual(["T1", "T2", "T3", "T4", "T5", "T6", "T7"]);
    expect(report.questions.activeTotal).toBe(4);
    expect(report.questions.sampledCount).toBe(4);
    expect(report.answers.totalResponses).toBe(8);
    expect(report.answers.validCount).toBe(5);
    expect(report.answers.emptyCount).toBe(1);
    expect(report.answers.failedCount).toBe(2);
    expect(report.answers.emptyAnswerRatio).toBe(0.125);
    expect(report.statusCounts["200"]).toBeGreaterThan(0);
    expect(report.statusCounts["304"]).toBe(1);
    expect(report.summary.totalSigungu).toBe(6);
    expect(report.summary.zeroMentionSigunguCount).toBe(3);
    expect(report.summary.zeroWithAmbiguousCount).toBe(1);
    expect(report.schemaMismatches).toEqual([]);

    // 동명이지역(가상고성군): 강원 단서 있는 응답은 강원만 +1, 단서 없는 응답은 둘 다 보류 +1
    const gwGoseong = report.sigunguList.find((s) => s.slug === "test-gw-goseong");
    const gnGoseong = report.sigunguList.find((s) => s.slug === "test-gn-goseong");
    expect(gwGoseong?.mentionCount).toBe(1);
    expect(gwGoseong?.ambiguousCount).toBe(1);
    expect(gnGoseong?.mentionCount).toBe(0);
    expect(gnGoseong?.ambiguousCount).toBe(1);

    // 응답 원문·질문 원문·키가 결과 및 체크포인트 파일 어디에도 저장되지 않았는지 확인
    const aggregateText = fs.readFileSync(result.aggregatePath, "utf8");
    const stateText = fs.readFileSync(result.statePath, "utf8");
    for (const rawSnippet of [
      "테스트강원도 가상고성군과 가상솔바람시를 추천합니다",
      "조용한 국내 주말 여행지",
      "해안 코스를 추천합니다",
      secret,
    ]) {
      expect(aggregateText).not.toContain(rawSnippet);
      expect(stateText).not.toContain(rawSnippet);
    }

    // 한국어 요약 필수 요소 확인
    expect(result.summaryText).toContain("받은 건수");
    expect(result.summaryText).toContain("언급 0회 시군구 수");
    expect(result.summaryText).toContain("다음에 할 일");
    expect(result.summaryText).toContain("출처: GenRank.com");
  });

  it("동명이지역 매칭 단위 테스트: 타 시·도 단서가 명확하면 오보류하지 않는다", () => {
    const built = buildSigunguCatalog({
      regions: [
        { id: "s1", slug: "gw", level: "sido", parent_id: null, name_ko: "테스트강원도", aliases: [] },
        { id: "s2", slug: "gn", level: "sido", parent_id: null, name_ko: "테스트경남도", aliases: [] },
        { id: "g1", slug: "gw-g", level: "sigungu", parent_id: "s1", name_ko: "가상고성군", aliases: [], leaves: [] },
        { id: "g2", slug: "gn-g", level: "sigungu", parent_id: "s2", name_ko: "가상고성군", aliases: [], leaves: [] },
      ],
    });
    const index = buildMatcherIndex(built.sigunguList);

    const matched = detectSigunguMentionsInResponse(
      { response_text: "테스트강원도 가상고성군에 다녀왔습니다." },
      index,
    );
    expect(Array.from(matched.matchedSlugs)).toEqual(["gw-g"]);
    expect(Array.from(matched.ambiguousSlugs)).toEqual([]);

    const ambiguous = detectSigunguMentionsInResponse(
      { response_text: "가상고성군에 다녀왔습니다." },
      index,
    );
    expect(Array.from(ambiguous.matchedSlugs)).toEqual([]);
    expect(Array.from(ambiguous.ambiguousSlugs).sort()).toEqual(["gn-g", "gw-g"]);
  });
});
