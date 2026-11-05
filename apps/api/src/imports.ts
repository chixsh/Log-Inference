import { createHash, randomBytes } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { Readable, Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import { fileURLToPath } from "node:url";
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

export interface ComposePromptOptions {
  /** Catalog skill id. When set, look for `skills/<id>/PROMPT-TEMPLATE.md`. */
  skillId?: string;
  /** Directory of `<skill-id>/PROMPT-TEMPLATE.md` folders. Defaults to the repo `skills/` directory. */
  skillsRoot?: string;
  /**
   * `create` builds the first ACP prompt from the skill execute fence when that file exists.
   * `execute` keeps the caller prompt and only appends IMPORT lines.
   */
  phase?: "create" | "execute";
  /**
   * First execute only, and only when `userText` is empty: task description used as the
   * hypothesis entrance if create never sent the skill template. Ignored when the prompt is non-empty.
   */
  emptyPromptHypothesis?: string;
}

const SKILL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const EXECUTE_HEADING = /首轮\s*execute|execute[-\s]?template/i;

/**
 * ACP prompt text. Looks only at `skills/<id>/PROMPT-TEMPLATE.md` (never `docs/Prompt-Templates.md`).
 * Skills without that file, or without a 首轮 execute / execute-template fence, stay
 * `userText` plus `IMPORT path=… bytes=… sha256=…` lines.
 * Create, when the fence exists, uses that file's description section plus the execute
 * fence as the spine, and injects the skill id, task description (hypothesis entrance,
 * R-GAP-15), and IMPORT lines.
 */
export function composePrompt(userText: string, imports: ImportFile[], options?: ComposePromptOptions): string {
  const skillId = options?.skillId;
  const template = skillId ? readSkillTemplate(skillId, options?.skillsRoot) : null;
  if (!template || !shouldUseTemplate(userText, options)) return appendImportLines(userText, imports);
  const hypothesis = options?.phase === "execute" ? (options.emptyPromptHypothesis ?? "") : userText;
  const parts = [
    `Skill: ${skillId}`,
    "",
    "Task description (hypothesis entrance only, R-GAP-15):",
    hypothesis.trim(),
  ];
  if (template.description) parts.push("", template.description);
  parts.push("", template.execute);
  return appendImportLines(parts.join("\n"), imports);
}

function shouldUseTemplate(userText: string, options?: ComposePromptOptions): boolean {
  const phase = options?.phase ?? "create";
  if (phase === "create") return true;
  return userText.trim().length === 0 && options?.emptyPromptHypothesis !== undefined;
}

function appendImportLines(userText: string, imports: ImportFile[]): string {
  if (imports.length === 0) return userText;
  const lines = imports.map((item) => `IMPORT path=${item.path} bytes=${item.size} sha256=${item.sha256}`);
  return `${userText}\n\n${lines.join("\n")}\n`;
}

const DESCRIPTION_HEADING = /描述模板|description(?:\s|-)?template/i;

interface SkillPromptTemplate {
  /** Body of the description section, including its heading, when the file has one. */
  description: string | null;
  /** First-round execute fence (hard constraints). */
  execute: string;
}

/** Markdown from a matching heading through the line before the next same-or-higher heading. */
function extractSection(markdown: string, headingRe: RegExp): string | null {
  const lines = markdown.split(/\r?\n/);
  let start = -1;
  let level = 0;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    const heading = /^(#{1,6})\s+/.exec(line);
    if (!heading) continue;
    if (start < 0) {
      if (headingRe.test(line)) {
        start = i;
        level = heading[1].length;
      }
      continue;
    }
    if (heading[1].length <= level) return lines.slice(start, i).join("\n").trim() || null;
  }
  if (start < 0) return null;
  const text = lines.slice(start).join("\n").trim();
  return text.length > 0 ? text : null;
}

/**
 * First fenced block under a 首轮 execute / execute-template heading.
 * Headings inside the fence (the A–E contract) stay in the block.
 */
function extractExecuteTemplate(markdown: string): string | null {
  const lines = markdown.split(/\r?\n/);
  let inSection = false;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i] ?? "";
    if (/^#{1,6}\s+/.test(line)) {
      inSection = EXECUTE_HEADING.test(line);
      continue;
    }
    if (!inSection || !/^\s*```/.test(line)) continue;
    const body: string[] = [];
    for (let j = i + 1; j < lines.length; j++) {
      if (/^\s*```/.test(lines[j] ?? "")) {
        const text = body.join("\n").trim();
        return text.length > 0 ? text : null;
      }
      body.push(lines[j] ?? "");
    }
    return null;
  }
  return null;
}

function defaultSkillsRoot(): string {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  for (let i = 0; i < 8; i++) {
    if (fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) return path.join(dir, "skills");
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../skills");
}

function readSkillTemplate(skillId: string, skillsRoot?: string): SkillPromptTemplate | null {
  if (!SKILL_ID_PATTERN.test(skillId)) return null;
  const root = path.resolve(skillsRoot ?? defaultSkillsRoot());
  const skillDir = path.join(root, skillId);
  const file = path.join(skillDir, "PROMPT-TEMPLATE.md");
  try {
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return null;
    const realRoot = fs.realpathSync(root);
    const realSkillDir = fs.realpathSync(skillDir);
    const realFile = fs.realpathSync(file);
    if (!realSkillDir.startsWith(realRoot + path.sep)) return null;
    if (!realFile.startsWith(realSkillDir + path.sep)) return null;
    const markdown = fs.readFileSync(realFile, "utf8");
    const execute = extractExecuteTemplate(markdown);
    if (!execute) return null;
    return { description: extractSection(markdown, DESCRIPTION_HEADING), execute };
  } catch {
    return null;
  }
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
