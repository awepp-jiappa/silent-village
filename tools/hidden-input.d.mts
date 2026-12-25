export function assertNoSecretCliArgs(argv: readonly string[]): void;
export function readHiddenKey(options?: {
  input?: NodeJS.ReadStream;
  output?: NodeJS.WriteStream;
  prompt?: string;
}): Promise<string>;
