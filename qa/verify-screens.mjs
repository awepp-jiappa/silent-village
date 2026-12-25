import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const playwrightTarget = process.env.PLAYWRIGHT_CORE_PATH || "playwright-core";
const { chromium } = require(playwrightTarget);

const APP_DIR = path.resolve(import.meta.dirname, "..");
const QA_DIR = process.env.QA_OUT_DIR || path.resolve(APP_DIR, "qa");
const TEMP_DIR =
  process.env.QA_TEMP_DIR || path.join(os.tmpdir(), "silent-village-qa");
const DATA_MODE = process.env.QA_DATA_MODE === "sample" ? "sample" : "live";
const PORT = Number(process.env.QA_PORT ?? 3045);
const BASE_URL = `http://127.0.0.1:${PORT}`;
const CHROMIUM_EXEC = process.env.CHROMIUM_EXECUTABLE_PATH || "";

const EXPECTED_SIDO_SHORT_NAMES = [
  "서울",
  "부산",
  "대구",
  "인천",
  "광주",
  "대전",
  "울산",
  "세종",
  "경기",
  "강원",
  "충북",
  "충남",
  "전북",
  "전남",
  "경북",
  "경남",
  "제주",
];

const TARGET_SLUG =
  DATA_MODE === "sample" ? "sample-sangol" : "gyeonggi-pyeongtaek-si";

const PAGES =
  DATA_MODE === "sample"
    ? [
        { key: "home", path: "/" },
        { key: "region", path: `/region/${TARGET_SLUG}` },
        { key: "card", path: `/card/${TARGET_SLUG}` },
        { key: "data", path: "/data" },
      ]
    : [
        { key: "home", path: "/" },
        { key: "region", path: `/region/${TARGET_SLUG}` },
        { key: "region-ongjin", path: "/region/incheon-ongjin-gun" },
        { key: "region-okcheon", path: "/region/chungbuk-okcheon-gun" },
        { key: "region-gyeryong", path: "/region/chungnam-gyeryong-si" },
        { key: "region-uijeongbu", path: "/region/gyeonggi-uijeongbu-si" },
        { key: "region-saha", path: "/region/busan-saha-gu" },
        { key: "card", path: `/card/${TARGET_SLUG}` },
        { key: "card-ongjin", path: "/card/incheon-ongjin-gun" },
        { key: "data", path: "/data" },
      ];

const VIEWPORTS = [
  { label: "390", width: 390, height: 844 },
  { label: "1280", width: 1280, height: 800 },
];

async function waitForServer(url, timeoutMs = 20000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch {
      // retry
    }
    await new Promise((r) => setTimeout(r, 300));
  }
  throw new Error(`서버 기동 시간 초과: ${url}`);
}

async function run() {
  fs.mkdirSync(QA_DIR, { recursive: true });
  fs.mkdirSync(TEMP_DIR, { recursive: true });

  const server = spawn(
    path.join(APP_DIR, "node_modules/.bin/next"),
    ["start", "-H", "127.0.0.1", "-p", String(PORT)],
    {
      cwd: APP_DIR,
      stdio: ["ignore", "pipe", "pipe"],
      env: { ...process.env, DATA_MODE },
    },
  );

  let serverLogs = "";
  server.stdout.on("data", (d) => {
    serverLogs += d.toString();
  });
  server.stderr.on("data", (d) => {
    serverLogs += d.toString();
  });

  let browser;
  const results = [];
  const errors = [];

  try {
    await waitForServer(`${BASE_URL}/`);

    browser = await chromium.launch({
      headless: true,
      executablePath:
        CHROMIUM_EXEC && fs.existsSync(CHROMIUM_EXEC) ? CHROMIUM_EXEC : undefined,
    });

    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        deviceScaleFactor: 2,
      });
      const page = await context.newPage();

      page.on("pageerror", (err) =>
        errors.push(`[${vp.label}] pageerror: ${err.message}`),
      );
      page.on("console", (msg) => {
        if (msg.type() === "error") {
          errors.push(`[${vp.label}] console.error: ${msg.text()}`);
        }
      });

      for (const route of PAGES) {
        const url = `${BASE_URL}${route.path}`;
        const response = await page.goto(url, { waitUntil: "networkidle" });
        await page.evaluate(async () => {
          await document.fonts?.ready;
        });

        const metrics = await page.evaluate(() => {
          const text = document.body.innerText;
          const sidoButtons = Array.from(
            document.querySelectorAll('[aria-label="시·도 바로가기 및 확대 필터"] button'),
          ).map((btn) => btn.textContent?.trim() ?? "");
          return {
            title: document.title,
            scrollWidth: document.documentElement.scrollWidth,
            innerWidth: window.innerWidth,
            overflowX: document.documentElement.scrollWidth > window.innerWidth,
            hasSampleBanner: text.includes("예시 데이터"),
            hasAttribution: text.includes("출처: GenRank.com"),
            hasDisclaimer: text.includes("품질·인기·판매 순위가 아닙니다"),
            sidoButtons,
          };
        });

        const fileName = `${route.key}-${vp.label}.png`;
        const filePath = path.join(QA_DIR, fileName);
        await page.screenshot({ path: filePath, fullPage: true });

        if (route.key === "home") {
          await page.screenshot({
            path: path.join(QA_DIR, `home-fold-${vp.label}.png`),
            fullPage: false,
          });
        }

        results.push({
          route: route.path,
          viewport: `${vp.width}x${vp.height}`,
          status: response?.status() ?? 0,
          screenshot: fileName,
          ...metrics,
        });

        if (response?.status() !== 200) {
          errors.push(`[${vp.label}] ${route.path} HTTP ${response?.status()}`);
        }
        if (metrics.overflowX) {
          errors.push(
            `[${vp.label}] ${route.path} 가로 오버플로: scrollWidth=${metrics.scrollWidth} > innerWidth=${metrics.innerWidth}`,
          );
        }
        if (DATA_MODE === "sample" && !metrics.hasSampleBanner) {
          errors.push(`[${vp.label}] ${route.path} '예시 데이터' 누락`);
        }
        if (DATA_MODE === "live" && metrics.hasSampleBanner) {
          errors.push(`[${vp.label}] ${route.path} live 모드에 '예시 데이터' 노출`);
        }
        if (!metrics.hasAttribution) {
          errors.push(`[${vp.label}] ${route.path} '출처: GenRank.com' 누락`);
        }
        if (!metrics.hasDisclaimer) {
          errors.push(`[${vp.label}] ${route.path} 순위 오해 방지 안내 누락`);
        }

        if (route.key === "home" && DATA_MODE === "live") {
          const labels = metrics.sidoButtons
            .filter((label) => label !== "전국")
            .map((label) => label.replace(/\s*\(\d+\)$/, ""));
          if (labels.length !== EXPECTED_SIDO_SHORT_NAMES.length) {
            errors.push(
              `[${vp.label}] 시·도 버튼 개수 불일치: ${labels.length} (기대 ${EXPECTED_SIDO_SHORT_NAMES.length})`,
            );
          }
          for (const expected of EXPECTED_SIDO_SHORT_NAMES) {
            if (!labels.includes(expected)) {
              errors.push(`[${vp.label}] 시·도 버튼 누락: ${expected} (실제: ${labels.join(", ")})`);
            }
          }
        }
      }

      if (vp.label === "390" && DATA_MODE === "live") {
        await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
        const gnChip = page
          .locator('[aria-label="시·도 바로가기 및 확대 필터"] button')
          .filter({ hasText: /^경남 \(/ })
          .first();
        await gnChip.scrollIntoViewIfNeeded();
        await page.screenshot({
          path: path.join(QA_DIR, "home-sido-scrolled-390.png"),
          fullPage: false,
        });
        await gnChip.click();
        await page.screenshot({
          path: path.join(QA_DIR, "home-zoom-gyeongnam-390.png"),
          fullPage: false,
        });
      }

      // 키보드 이동 확인 (첫 화면 지도 타일)
      if (vp.label === "1280") {
        await page.goto(`${BASE_URL}/`, { waitUntil: "networkidle" });
        const firstTile = page.locator("button.map-tile").first();
        await firstTile.focus();
        const beforeLabel = await page.evaluate(
          () => document.activeElement?.getAttribute("aria-label") ?? "",
        );
        await page.keyboard.press("ArrowRight");
        const afterLabel = await page.evaluate(
          () => document.activeElement?.getAttribute("aria-label") ?? "",
        );
        if (!beforeLabel || !afterLabel || beforeLabel === afterLabel) {
          errors.push(
            `키보드 방향키 이동 실패: before="${beforeLabel}" after="${afterLabel}"`,
          );
        }
      }

      await context.close();
    }

    // 404 및 서버 렌더링 PNG 라우트 확인
    const notFoundRes = await fetch(`${BASE_URL}/region/non-existent-slug`);
    if (notFoundRes.status !== 404) {
      errors.push(`/region/non-existent-slug expected 404, got ${notFoundRes.status}`);
    }

    for (const pngSlug of DATA_MODE === "live"
      ? [TARGET_SLUG, "incheon-ongjin-gun", "gyeonggi-uijeongbu-si"]
      : [TARGET_SLUG]) {
      const ogRes = await fetch(`${BASE_URL}/api/og/${pngSlug}`);
      const ogBuf = Buffer.from(await ogRes.arrayBuffer());
      const ogPath = path.join(TEMP_DIR, `qa-og-${pngSlug}.png`);
      fs.writeFileSync(ogPath, ogBuf);
      console.log(
        "OG PNG:",
        ogRes.status,
        ogRes.headers.get("content-type"),
        ogBuf.length,
        "bytes ->",
        ogPath,
      );
      if (
        ogRes.status !== 200 ||
        !ogRes.headers.get("content-type")?.includes("image/png")
      ) {
        errors.push(
          `/api/og/${pngSlug} unexpected status/type: ${ogRes.status} ${ogRes.headers.get("content-type")}`,
        );
      }

      const cardRes = await fetch(`${BASE_URL}/api/card/${pngSlug}`);
      const cardBuf = Buffer.from(await cardRes.arrayBuffer());
      const cardPath = path.join(TEMP_DIR, `qa-card-${pngSlug}.png`);
      fs.writeFileSync(cardPath, cardBuf);
      console.log(
        "Card PNG:",
        cardRes.status,
        cardRes.headers.get("content-type"),
        cardBuf.length,
        "bytes ->",
        cardPath,
      );
      if (
        cardRes.status !== 200 ||
        !cardRes.headers.get("content-type")?.includes("image/png")
      ) {
        errors.push(
          `/api/card/${pngSlug} unexpected status/type: ${cardRes.status} ${cardRes.headers.get("content-type")}`,
        );
      }
    }

    console.log(JSON.stringify(results, null, 2));

    if (errors.length > 0) {
      console.error("QA ERRORS:\n" + errors.join("\n"));
      process.exitCode = 1;
    } else {
      console.log("ALL QA CHECKS PASSED.");
    }
  } finally {
    if (browser) await browser.close();
    server.kill("SIGTERM");
    await new Promise((resolve) => {
      server.once("exit", resolve);
      setTimeout(resolve, 2000);
    });
    if (process.exitCode && serverLogs) {
      console.error("SERVER LOGS:\n" + serverLogs);
    }
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
