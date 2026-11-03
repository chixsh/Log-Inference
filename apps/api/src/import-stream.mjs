import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const CARRY_LIMIT = 8192;

/**
 * Stream an import file that must stay inside workdir.
 * Counts bytes from chunks. Never calls readFile / readFileSync.
 */
export async function streamImportSummary(filePath, workdir) {
  const real = assertImportReadable(filePath, workdir);
  const hash = createHash("sha256");
  let bytes = 0;
  let lines = 0;
  const firstLines = [];
  let carry = "";
  let storedOpenLine = false;
  const stream = fs.createReadStream(real, { highWaterMark: 16 * 1024 });
  try {
    for await (const chunk of stream) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
      bytes += buf.length;
      hash.update(buf);
      carry += buf.toString("utf8");
      let newline = carry.indexOf("\n");
      while (newline !== -1) {
        const line = carry.slice(0, newline).replace(/\r$/, "");
        carry = carry.slice(newline + 1);
        lines += 1;
        storedOpenLine = false;
        if (firstLines.length < 3) firstLines.push(line.slice(0, 160));
        newline = carry.indexOf("\n");
      }
      if (carry.length > CARRY_LIMIT) {
        if (!storedOpenLine && firstLines.length < 3) firstLines.push(carry.slice(0, 160));
        storedOpenLine = true;
        carry = carry.slice(-256);
      }
    }
  } finally {
    stream.destroy();
  }
  if (carry.length > 0 && !storedOpenLine) {
    lines += 1;
    if (firstLines.length < 3) firstLines.push(carry.slice(0, 160));
  }
  return {
    path: real,
    bytes,
    sha256: hash.digest("hex"),
    lines,
    firstLines,
  };
}

export function assertImportReadable(filePath, workdir) {
  if (typeof filePath !== "string" || filePath.length === 0 || filePath.includes("\0")) {
    throw new Error("import path rejected");
  }
  if (filePath.split(/[\\/]/).includes("..")) {
    throw new Error("import path rejected");
  }
  const root = fs.realpathSync(workdir);
  let real;
  try {
    const listed = fs.lstatSync(filePath);
    if (!listed.isFile() && !listed.isSymbolicLink()) {
      throw new Error("import path rejected");
    }
    real = fs.realpathSync(filePath);
    if (!fs.statSync(real).isFile()) throw new Error("import path rejected");
  } catch (error) {
    if (error instanceof Error && /import path/.test(error.message)) throw error;
    throw new Error("import path rejected");
  }
  const prefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
  if (real !== root && !real.startsWith(prefix)) {
    throw new Error("import path escapes workdir");
  }
  return real;
}
