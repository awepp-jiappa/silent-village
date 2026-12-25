#!/usr/bin/env node
/**
 * 「말 없는 마을」 GenRank API v2 데이터 수집 CLI (한 줄 실행).
 * - 키는 환경변수(GENRANK_API_KEY) 또는 앱 폴더 내 .env.local/.env 에서 읽는다.
 *   없으면 대화형 터미널에서 화면에 보이지 않게 입력받는다. 메모리에서만 쓰고 끝낸다.
 * - 명령줄 인자로 키를 직접 받지 않는다.
 * - --test 옵션으로 네트워크 호출 없이 가짜 응답 시험 모드를 실행한다.
 */

import path from "node:path";
import { fileURLToPath } from "node:url";
import { TRAVEL_CATEGORY_RE, runCollector } from "./collector-core.mjs";
import { HARD_MAX_PER_MINUTE, HARD_MAX_PER_RUN, redactSecret } from "./genrank-http.mjs";
import { assertNoSecretCliArgs, readHiddenKey } from "./hidden-input.mjs";
import { defaultKeyFiles, readKeyFromFiles } from "./key-file.mjs";
import { createMockGenrankFetch } from "./mock-fixtures.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, "..");

function printUsage() {
  console.log(
    [
      "사용법:",
      "  node tools/collect-genrank.mjs                 # 실제 수집 (GENRANK_API_KEY 또는 .env.local, 없으면 숨김 입력)",
      "  node tools/collect-genrank.mjs --test          # 시험 모드 (가짜 응답, 네트워크 0건)",
      "",
      "선택 옵션:",
      "  --out <폴더>           결과·상태 JSON 저장 폴더",
      "  --fresh                이전 이어받기 상태를 무시하고 T1부터 새로 시작",
      `  --max-requests <숫자>  이번 실행 최대 요청 수 (1~${HARD_MAX_PER_RUN}, 기본 ${HARD_MAX_PER_RUN})`,
      `  --max-per-min <숫자>   분당 최대 요청 수 (1~${HARD_MAX_PER_MINUTE}, 기본 ${HARD_MAX_PER_MINUTE})`,
      "  -h, --help             도움말",
    ].join("\n"),
  );
}

/** @param {string[]} argv */
function parseArgs(argv) {
  assertNoSecretCliArgs(argv);
  let testMode = false;
  let fresh = false;
  let help = false;
  /** @type {string | null} */
  let outDir = null;
  let maxPerRun = HARD_MAX_PER_RUN;
  let maxPerMinute = HARD_MAX_PER_MINUTE;

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--test") {
      testMode = true;
    } else if (arg === "--fresh") {
      fresh = true;
    } else if (arg === "-h" || arg === "--help") {
      help = true;
    } else if (arg === "--out") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("--out 옵션 뒤에 폴더 경로를 입력하세요.");
      }
      outDir = path.resolve(next);
      i += 1;
    } else if (arg === "--max-requests") {
      const next = Number(argv[i + 1]);
      if (!Number.isFinite(next) || next < 1) {
        throw new Error("--max-requests 옵션 뒤에 1 이상 숫자를 입력하세요.");
      }
      maxPerRun = Math.min(HARD_MAX_PER_RUN, Math.floor(next));
      i += 1;
    } else if (arg === "--max-per-min") {
      const next = Number(argv[i + 1]);
      if (!Number.isFinite(next) || next < 1) {
        throw new Error("--max-per-min 옵션 뒤에 1 이상 숫자를 입력하세요.");
      }
      maxPerMinute = Math.min(HARD_MAX_PER_MINUTE, Math.floor(next));
      i += 1;
    } else {
      // 알 수 없는 인자는 값 자체(실수로 붙여 넣은 키일 수 있음)를 출력하지 않는다.
      throw new Error("허용되지 않은 인자가 있습니다. 키는 인자로 넣지 말고 --help 로 옵션을 확인하세요.");
    }
  }

  return { testMode, fresh, help, outDir, maxPerRun, maxPerMinute };
}

async function main() {
  /** @type {string} */
  let apiKey = "";

  try {
    const opts = parseArgs(process.argv.slice(2));
    if (opts.help) {
      printUsage();
      return;
    }

    const defaultOut = opts.testMode
      ? path.join(APP_ROOT, "collector-output", "test-run")
      : path.join(APP_ROOT, "collector-output");
    const outputDir = opts.outDir ?? defaultOut;

    if (opts.testMode) {
      apiKey = "TEST_DUMMY_KEY_NO_NETWORK";
      console.log("[시험 모드] 실제 네트워크 요청 없이 가짜 응답으로 T1~T7을 실행합니다.");
    } else if (typeof process.env.GENRANK_API_KEY === "string" && process.env.GENRANK_API_KEY.trim()) {
      apiKey = process.env.GENRANK_API_KEY.trim();
      console.log("환경변수 GENRANK_API_KEY 사용");
    } else {
      const found = readKeyFromFiles(defaultKeyFiles(APP_ROOT));
      if (found.key) {
        apiKey = found.key;
        console.log(`키 파일 사용: ${found.file}`);
      } else {
        console.log(
          found.seen.length > 0
            ? `키 파일은 있지만 GENRANK_API_KEY 항목이 없습니다: ${found.seen.join(", ")}`
            : "로컬 키 파일(.env.local)을 찾지 못했습니다.",
        );
        apiKey = await readHiddenKey();
      }
    }

    const result = await runCollector({
      mode: opts.testMode ? "test" : "live",
      apiKey,
      outputDir,
      fresh: opts.fresh,
      maxPerMinute: opts.maxPerMinute,
      maxPerRun: opts.maxPerRun,
      waitOnMinuteLimit: !opts.testMode,
      categoryFilter: opts.testMode ? null : TRAVEL_CATEGORY_RE,
      rawCacheDir: opts.testMode ? null : path.join(outputDir, "raw"),
      fetchImpl: opts.testMode ? createMockGenrankFetch() : globalThis.fetch,
      sleepFn: opts.testMode ? async () => {} : undefined,
      onProgress: (msg) => console.log(`- ${msg}`),
    });

    console.log("");
    console.log(result.summaryText);
    if (result.report.runInfo.stoppedEarly && !opts.testMode) {
      process.exitCode = 2;
    }
  } catch (err) {
    console.error(`[중단] ${redactSecret(err, apiKey)}`);
    process.exitCode = 1;
  } finally {
    apiKey = "";
  }
}

main();
