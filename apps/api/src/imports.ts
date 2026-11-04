import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { MAX_IMPORT_BYTES, MAX_IMPORT_FILES, MAX_IMPORT_TOTAL_BYTES, type ImportFile } from "@vtask/shared";
import { HttpError } from "./http-error.js";
import { assertSafeFilename, realpathInside } from "./sandbox.js";

export interface StagedImport {
  filename: string;
  tempPath: string;
  size: number;
  sha256: string;
}

const TEXT_EXTENSIONS = new Set([".log", ".txt", ".md"]);
const BINARY_EXTENSIONS = new Set([".dlt"]);
const ALLOWED_EXTENSIONS = new Set([...TEXT_EXTENSIONS, ...BINARY_EXTENSIONS]);
const ALLOWED_CONTENT_TYPES = new Set([
  "",
  "text/plain",
  "text/markdown",
  "text/x-log",
  "application/octet-stream",
]);

/** Reject disallowed names and MIME types before any task-workdir write. */
export function assertImportType(filename: string, mimetype?: string): void {
  const extension = path.extname(filename).toLowerCase();
  if (!ALLOWED_EXTENSIONS.has(extension)) {
    throw new HttpError(400, "bad_request", "Import type must be .log, .txt, .md, or .dlt");
  }
  if (BINARY_EXTENSIONS.has(extension)) return;
  const type = (mimetype ?? "").split(";")[0].trim().toLowerCase();
  if (!ALLOWED_CONTENT_TYPES.has(type)) {
    throw new HttpError(400, "bad_request", `Import content type ${type || "unknown"} is not allowed`);
  }
}

export function composePrompt(userText: string, imports: ImportFile[]): string {
  if (imports.length === 0) return userText;
  const lines = imports.map((item) => `IMPORT path=${item.path} bytes=${item.size} sha256=${item.sha256}`);
  return `${userText}\n\n${lines.join("\n")}\n`;
}

export function isBinaryImport(filename: string): boolean {
  return BINARY_EXTENSIONS.has(path.extname(filename).toLowerCase());
}

export async function spoolUpload(
  source: Readable,
  maxBytes = MAX_IMPORT_BYTES,
  options?: { binary?: boolean },
): Promise<StagedImport & { filename?: string }> {
  const binary = options?.binary === true;
  const tempPath = path.join(os.tmpdir(), `vtask-upload-${randomBytes(8).toString("hex")}`);
  const hash = createHash("sha256");
  const decoder = binary ? null : new TextDecoder("utf-8", { fatal: true });
  let size = 0;
  const limiter = new Transform({
    transform(chunk, _encoding, callback) {
      const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as string);
      size += buf.length;
      if (size > maxBytes) {
        callback(new HttpError(413, "payload_too_large", `Import exceeds ${MAX_IMPORT_BYTES} bytes`));
        return;
      }
      if (!binary && buf.includes(0)) {
        callback(new HttpError(400, "bad_request", "Import must be text; binary content is rejected"));
        return;
      }
      if (decoder) {
        try {
          decoder.decode(buf, { stream: true });
        } catch {
          callback(new HttpError(400, "bad_request", "Import must be UTF-8 text"));
          return;
        }
      }
      hash.update(buf);
      callback(null, buf);
    },
    flush(callback) {
      if (size === 0) {
        callback(new HttpError(400, "bad_request", "Import file is empty"));
        return;
      }
      if (!decoder) {
        callback();
        return;
      }
      try {
        decoder.decode();
        callback();
      } catch {
        callback(new HttpError(400, "bad_request", "Import must be UTF-8 text"));
      }
    },
  });
  try {
    await pipeline(source, limiter, fs.createWriteStream(tempPath, { flags: "wx" }));
  } catch (error) {
    fs.rmSync(tempPath, { force: true });
    throw error;
  }
  return { filename: "", tempPath, size, sha256: hash.digest("hex") };
}

export async function commitStagedImport(workdir: string, staged: StagedImport): Promise<ImportFile> {
  const filename = assertSafeFilename(staged.filename);
  assertQuota(workdir, staged.size);
  const dest = prepareDestination(workdir, filename);
  if (fs.existsSync(dest)) {
    throw new HttpError(409, "conflict", `Import already exists: ${filename}`);
  }
  try {
    fs.renameSync(staged.tempPath, dest);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code !== "EXDEV") throw error;
    await pipeline(fs.createReadStream(staged.tempPath), fs.createWriteStream(dest, { flags: "wx" }));
    fs.rmSync(staged.tempPath, { force: true });
  }
  let real: string;
  try {
    real = realpathInside(workdir, dest, "file");
  } catch (error) {
    fs.rmSync(dest, { force: true });
    throw error;
  }
  const meta: ImportFile = { filename, path: real, size: staged.size, sha256: staged.sha256 };
  rememberImport(workdir, meta);
  return meta;
}

export function lookupImport(workdir: string, filename: string): ImportFile {
  const safe = assertSafeFilename(filename);
  const found = readManifest(workdir).find((item) => item.filename === safe);
  if (!found) throw new HttpError(404, "not_found", `Import not found: ${safe}`);
  const real = realpathInside(workdir, path.join(workdir, "imports", safe), "file");
  return { ...found, path: real, size: fs.statSync(real).size };
}

export function discardStaged(staged: StagedImport | undefined): void {
  if (!staged) return;
  fs.rmSync(staged.tempPath, { force: true });
}

function prepareDestination(workdir: string, filename: string): string {
  const importsDir = path.join(workdir, "imports");
  fs.mkdirSync(importsDir, { recursive: true });
  realpathInside(workdir, importsDir, "any");
  const dest = path.join(importsDir, filename);
  realpathInside(workdir, dest, "any");
  return dest;
}

function assertQuota(workdir: string, incoming: number): void {
  if (incoming > MAX_IMPORT_BYTES) {
    throw new HttpError(413, "payload_too_large", `Import exceeds ${MAX_IMPORT_BYTES} bytes`);
  }
  const importsDir = path.join(workdir, "imports");
  if (!fs.existsSync(importsDir)) return;
  let total = 0;
  let count = 0;
  for (const name of fs.readdirSync(importsDir)) {
    if (name === "manifest.json" || name.startsWith(".manifest-")) continue;
    const full = path.join(importsDir, name);
    const listed = fs.lstatSync(full);
    if (listed.isSymbolicLink()) {
      throw new HttpError(400, "bad_request", "Import path is outside the task workdir");
    }
    if (!listed.isFile()) continue;
    total += listed.size;
    count += 1;
  }
  if (count >= MAX_IMPORT_FILES) {
    throw new HttpError(413, "payload_too_large", `A task can hold at most ${MAX_IMPORT_FILES} import files`);
  }
  if (total + incoming > MAX_IMPORT_TOTAL_BYTES) {
    throw new HttpError(413, "payload_too_large", `Task imports exceed ${MAX_IMPORT_TOTAL_BYTES} bytes`);
  }
}

function readManifest(workdir: string): ImportFile[] {
  const file = path.join(workdir, "imports", "manifest.json");
  if (!fs.existsSync(file)) return [];
  const real = realpathInside(workdir, file, "file");
  const parsed = JSON.parse(fs.readFileSync(real, "utf8")) as { files?: ImportFile[] };
  return Array.isArray(parsed.files) ? parsed.files : [];
}

function rememberImport(workdir: string, meta: ImportFile): void {
  const importsDir = path.join(workdir, "imports");
  realpathInside(workdir, importsDir, "any");
  const files = readManifest(workdir).filter((item) => item.filename !== meta.filename);
  files.push(meta);
  const tmp = path.join(importsDir, `.manifest-${process.pid}-${randomBytes(4).toString("hex")}.json`);
  fs.writeFileSync(tmp, JSON.stringify({ files }, null, 2));
  fs.renameSync(tmp, path.join(importsDir, "manifest.json"));
}
