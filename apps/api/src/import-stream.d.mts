export function streamImportSummary(
  filePath: string,
  workdir: string,
): Promise<{
  path: string;
  bytes: number;
  sha256: string;
  lines: number;
  firstLines: string[];
}>;

export function assertImportReadable(filePath: string, workdir: string): string;
