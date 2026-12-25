/**
 * 화면에 글자가 보이지 않게 API 키를 입력받는 모듈.
 * - 키를 파일·로그·명령줄 인자·셸 기록·오류 메시지에 남기지 않는다.
 * - 비밀값 파일(.env* 등)이나 환경변수를 읽지 않는다.
 */

/**
 * 명령줄 인자에 키를 직접 넘기려는 시도가 있는지 차단한다.
 * 인자 값 자체는 절대 오류 메시지에 포함하지 않는다.
 * @param {readonly string[]} argv
 */
export function assertNoSecretCliArgs(argv) {
  for (const arg of argv) {
    const lower = arg.toLowerCase();
    if (
      lower === "--key" ||
      lower.startsWith("--key=") ||
      lower === "--api-key" ||
      lower.startsWith("--api-key=") ||
      lower === "--apikey" ||
      lower.startsWith("--apikey=") ||
      lower === "--token" ||
      lower.startsWith("--token=") ||
      lower === "-k" ||
      lower === "--env" ||
      lower.startsWith("--env=") ||
      lower === "--env-file" ||
      lower.startsWith("--env-file=") ||
      arg.includes("grk_")
    ) {
      throw new Error(
        "API 키나 비밀값 파일 경로는 명령줄 인자로 받지 않습니다. 인자 없이 실행한 뒤 숨김 입력창에 붙여 넣으세요.",
      );
    }
  }
}

/**
 * TTY 에서 에코 없이 키 한 줄을 메모리로만 읽는다.
 * @param {{
 *   input?: NodeJS.ReadStream,
 *   output?: NodeJS.WriteStream,
 *   prompt?: string,
 * }} [options]
 * @returns {Promise<string>}
 */
export function readHiddenKey(options = {}) {
  const input = options.input ?? process.stdin;
  const output = options.output ?? process.stdout;
  const prompt =
    options.prompt ??
    "GenRank API 키를 입력하고 Enter를 누르세요 (화면에 보이지 않으며 파일·기록에 남지 않습니다): ";

  if (!input.isTTY) {
    return Promise.reject(
      new Error(
        "숨김 입력은 대화형 터미널(TTY)에서만 동작합니다. 파이프나 백그라운드 없이 직접 실행하세요.",
      ),
    );
  }

  return new Promise((resolve, reject) => {
    /** @type {string[]} */
    const chars = [];
    const wasRaw = Boolean(input.isRaw);

    const cleanup = () => {
      input.removeListener("data", onData);
      if (typeof input.setRawMode === "function") {
        input.setRawMode(wasRaw);
      }
      input.pause();
    };

    /** @param {Buffer | string} chunk */
    const onData = (chunk) => {
      const str = typeof chunk === "string" ? chunk : chunk.toString("utf8");
      for (const ch of str) {
        if (ch === "\u0003") {
          // Ctrl+C
          chars.length = 0;
          cleanup();
          output.write("\n");
          reject(new Error("입력이 취소되었습니다."));
          return;
        }
        if (ch === "\r" || ch === "\n") {
          const value = chars.join("").trim();
          chars.length = 0;
          cleanup();
          output.write("\n");
          if (!value) {
            reject(new Error("빈 값은 사용할 수 없습니다. 키를 입력한 뒤 Enter를 누르세요."));
            return;
          }
          resolve(value);
          return;
        }
        if (ch === "\u0004") {
          // Ctrl+D
          const value = chars.join("").trim();
          chars.length = 0;
          cleanup();
          output.write("\n");
          if (!value) {
            reject(new Error("입력이 종료되었습니다."));
            return;
          }
          resolve(value);
          return;
        }
        if (ch === "\u007f" || ch === "\b") {
          chars.pop();
          continue;
        }
        // 제어 문자는 무시하고 일반 문자만 누적
        if (ch >= " ") {
          chars.push(ch);
        }
      }
    };

    output.write(prompt);
    if (typeof input.setRawMode === "function") {
      input.setRawMode(true);
    }
    input.resume();
    input.on("data", onData);
  });
}
