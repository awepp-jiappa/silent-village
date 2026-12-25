/**
 * 로컬 키 파일(.env.local 등)에서 GenRank API 키 한 항목만 읽는다.
 * - 앱 루트 내부(.env.local, .env) 또는 GENRANK_KEY_FILE 환경변수로 명시한 파일만 본다.
 * - 이름에 GENRANK 가 들어간 항목만 읽으며, 값은 돌려주기만 하고 출력·저장하지 않는다.
 */
import fs from "node:fs";
import path from "node:path";

/** @param {string} appRoot */
export function defaultKeyFiles(appRoot) {
  const files = [];
  if (typeof process.env.GENRANK_KEY_FILE === "string" && process.env.GENRANK_KEY_FILE.trim()) {
    files.push(path.resolve(process.env.GENRANK_KEY_FILE.trim()));
  }
  files.push(path.join(appRoot, ".env.local"));
  files.push(path.join(appRoot, ".env"));
  return files;
}

/** @param {string} text */
export function parseGenrankKey(text) {
  for (const raw of text.replace(/^\uFEFF/, "").split(/\r?\n/)) {
    const m = raw.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if (!m || !/GENRANK/i.test(m[1])) continue;
    let value = m[2];
    const quoted = value.match(/^(["'])(.*?)\1/);
    value = quoted ? quoted[2] : value.replace(/\s+#.*$/, "");
    value = value.trim();
    if (value) return value;
  }
  return "";
}

/** @param {string[]} files @returns {{ key: string, file: string, seen: string[] }} */
export function readKeyFromFiles(files) {
  const seen = [];
  for (const file of files) {
    let text;
    try {
      text = fs.readFileSync(file, "utf8");
    } catch {
      continue;
    }
    seen.push(file);
    const key = parseGenrankKey(text);
    if (key) return { key, file, seen };
  }
  return { key: "", file: "", seen };
}
