import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKILL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const REQUIRED_NAMES = ["SKILL.md", "PROMPT-TEMPLATE.md"];
const BINDING_LINE =
  /load and follow|rule source|index of rule|shape of a finished report|procedure that must|工作副本/i;
const NEGATIVE_LINE = /不读取|不套用|不会改去读|does not use|do not use|do not read|不要套/i;

export class ProjectSkillError extends Error {
  constructor(message) {
    super(message);
    this.name = "ProjectSkillError";
  }
}

/** Repo root that contains this API module. Process cwd and the user profile are not consulted. */
export function projectRootFromModule(moduleUrl = import.meta.url) {
  let dir = path.dirname(fileURLToPath(moduleUrl));
  for (let i = 0; i < 8; i += 1) {
    if (fs.existsSync(path.join(dir, "pnpm-workspace.yaml"))) return dir;
    const parent = path.dirname(dir);
    if (parent === dir) break;
    dir = parent;
  }
  throw new ProjectSkillError(
    `Project root was not found from ${fileURLToPath(moduleUrl)}. No home or global skill directory was searched.`,
  );
}

export function defaultSkillsRoot(moduleUrl = import.meta.url) {
  return path.join(projectRootFromModule(moduleUrl), "skills");
}

/**
 * Lexical path of `<skillsRoot>/<skillId>/SKILL.md`.
 * `pathApi` is `path` or `path.win32` so the same containment rule is tested on both.
 * `path.win32` checks are a simulation; they do not run a Windows process.
 */
export function projectSkillFile(skillsRoot, skillId, pathApi = path) {
  if (!SKILL_ID_PATTERN.test(String(skillId ?? ""))) {
    throw new ProjectSkillError(`Skill id ${String(skillId)} is not a project-relative skill id. No directory was searched.`);
  }
  const root = pathApi.resolve(skillsRoot);
  const skillFile = pathApi.resolve(root, skillId, "SKILL.md");
  const relative = pathApi.relative(root, skillFile);
  if (relative === "" || relative.startsWith("..") || pathApi.isAbsolute(relative)) {
    throw new ProjectSkillError(
      `Project skill "${skillId}" is outside ${root}. No other directory was searched.`,
    );
  }
  return skillFile;
}

/**
 * Lexical project path for a reference named by the skill package.
 * `path.win32` is a simulation; this function does not touch a Windows filesystem.
 */
export function projectRelativeFile(projectRoot, ref, pathApi = path) {
  const raw = String(ref ?? "").trim().replaceAll("\\", "/");
  const parts = raw.split("/").filter((part) => part.length > 0);
  const root = pathApi.resolve(projectRoot);
  if (
    !raw
    || raw.includes("\0")
    || raw.startsWith("/")
    || /^[A-Za-z]:/.test(raw)
    || parts.length === 0
    || parts.some((part) => part === "." || part === "..")
  ) {
    throw new ProjectSkillError(
      `Project resource "${raw}" is outside ${root}. No other directory was searched.`,
    );
  }
  const file = pathApi.resolve(root, ...parts);
  const relative = pathApi.relative(root, file);
  if (relative === "" || relative.startsWith("..") || pathApi.isAbsolute(relative)) {
    throw new ProjectSkillError(
      `Project resource "${raw}" is outside ${root}. No other directory was searched.`,
    );
  }
  return file;
}

export function readProjectSkill(skillId, skillsRoot = defaultSkillsRoot()) {
  const pkg = loadProjectSkillPackage(skillId, skillsRoot);
  const skill = pkg.files.find((file) => file.name === "SKILL.md");
  return {
    skillsRoot: pkg.skillsRoot,
    projectRoot: pkg.projectRoot,
    skillId,
    skillFile: skill.path,
    sha256: skill.sha256,
    bytes: skill.bytes,
  };
}

function byteCap(maxBytes) {
  if (maxBytes !== undefined && maxBytes !== null) {
    if (!Number.isInteger(maxBytes) || maxBytes < 1) {
      throw new ProjectSkillError(
        `Project skill byte limit ${String(maxBytes)} is not a positive integer. No prompt was sent.`,
      );
    }
    return maxBytes;
  }
  const raw = process.env.PROJECT_SKILL_MAX_BYTES;
  if (raw == null || raw === "") return null;
  if (!/^[1-9]\d*$/.test(raw)) {
    throw new ProjectSkillError(
      `PROJECT_SKILL_MAX_BYTES=${raw} is not a positive integer. No prompt was sent.`,
    );
  }
  return Number(raw);
}

function instructionRefs(text) {
  const refs = [];
  for (const line of String(text).split(/\r?\n/)) {
    if (NEGATIVE_LINE.test(line) || !BINDING_LINE.test(line)) continue;
    const found = new Set();
    for (const match of line.matchAll(/`([^`\n]+)`/g)) {
      const token = match[1].trim();
      if (isMarkdownRef(token)) found.add(token);
    }
    for (const match of line.matchAll(/(?:^|[\s:(])((?:skills|docs)\/[A-Za-z0-9._/-]+\.md)\b/g)) {
      found.add(match[1]);
    }
    for (const token of found) refs.push(token);
  }
  return refs;
}

function isMarkdownRef(token) {
  if (!token.endsWith(".md")) return false;
  if (/[<>*\s]/.test(token) || token.startsWith("/") || /^[A-Za-z]:/.test(token)) return false;
  return token.startsWith("skills/") || token.startsWith("docs/");
}

function readContained(skillId, projectRoot, ref) {
  const lexical = projectRelativeFile(projectRoot, ref);
  let realFile;
  try {
    if (!fs.existsSync(lexical)) {
      throw new Error("missing");
    }
    realFile = fs.realpathSync(lexical);
  } catch {
    throw new ProjectSkillError(
      `Project skill "${skillId}" was not readable at ${lexical}. No other directory was searched.`,
    );
  }
  const realRoot = fs.realpathSync(projectRoot);
  const relative = path.relative(realRoot, realFile);
  if (relative === "" || relative.startsWith("..") || path.isAbsolute(relative)) {
    throw new ProjectSkillError(
      `Project skill "${skillId}" escapes ${realRoot} at ${lexical}. No other directory was searched.`,
    );
  }
  let stat;
  try {
    stat = fs.statSync(realFile);
  } catch {
    throw new ProjectSkillError(
      `Project skill "${skillId}" was not readable at ${lexical}. No other directory was searched.`,
    );
  }
  if (!stat.isFile()) {
    throw new ProjectSkillError(
      `Project skill "${skillId}" was not readable at ${lexical}. No other directory was searched.`,
    );
  }
  const bytes = fs.readFileSync(realFile);
  const rel = ref.replaceAll("\\", "/");
  return {
    name: path.posix.basename(rel),
    rel,
    path: realFile,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    bytes: bytes.length,
    text: bytes.toString("utf8"),
  };
}

/**
 * Read the selected project package: SKILL.md, PROMPT-TEMPLATE.md, and the
 * project files those two instruction texts actually name. Referenced files
 * are not scanned for further paths. Missing, escaped, or unreadable files throw.
 * No home, global, or other project directory is opened.
 *
 * `maxBytes` and PROJECT_SKILL_MAX_BYTES are an explicit ceiling. This repository
 * does not record a backend payload limit; when neither is set the bytes are kept
 * whole and nothing is truncated.
 */
export function loadProjectSkillPackage(skillId, skillsRoot = defaultSkillsRoot(), options = {}) {
  const root = path.resolve(skillsRoot);
  const skillFile = projectSkillFile(root, skillId);
  const projectRoot = path.resolve(root, "..");
  const files = [];
  const seen = new Set();
  const add = (ref) => {
    const file = readContained(skillId, projectRoot, ref);
    if (seen.has(file.path)) return;
    seen.add(file.path);
    files.push(file);
  };
  const relOf = (abs) => path.relative(projectRoot, abs).split(path.sep).join("/");
  for (const name of REQUIRED_NAMES) {
    add(relOf(name === "SKILL.md" ? skillFile : path.join(path.dirname(skillFile), name)));
  }
  const seeds = files.slice();
  for (const seed of seeds) {
    for (const ref of instructionRefs(seed.text)) add(ref);
  }
  const cap = byteCap(options.maxBytes);
  const packageBytes = files.reduce((sum, file) => sum + file.bytes, 0);
  if (cap != null && packageBytes > cap) {
    throw new ProjectSkillError(
      `Project skill "${skillId}" package is ${packageBytes} bytes, over the configured limit of ${cap} bytes. No prompt was sent. No other directory was searched.`,
    );
  }
  return {
    skillId,
    skillsRoot: fs.realpathSync(root),
    projectRoot: fs.realpathSync(projectRoot),
    files,
    packageBytes,
  };
}

/** Directories under skillsRoot whose package passes the same reader as create and execute. */
export function listProjectSkills(skillsRoot = defaultSkillsRoot(), metadata = []) {
  const root = path.resolve(skillsRoot);
  if (!fs.existsSync(root) || !fs.statSync(root).isDirectory()) return [];
  const found = [];
  for (const name of fs.readdirSync(root)) {
    if (!SKILL_ID_PATTERN.test(name)) continue;
    if (!projectSkillAvailable(name, root)) continue;
    const meta = metadata.find((item) => item.id === name);
    found.push({
      id: name,
      label: meta?.label || name,
      summary: meta?.summary || "",
    });
  }
  found.sort((a, b) => a.id.localeCompare(b.id));
  return found;
}

export function projectSkillAvailable(skillId, skillsRoot = defaultSkillsRoot()) {
  try {
    loadProjectSkillPackage(skillId, skillsRoot);
    return true;
  } catch (error) {
    if (error instanceof ProjectSkillError) return false;
    throw error;
  }
}

function renderPackage(pkg) {
  const skill = pkg.files[0];
  if (!skill || skill.name !== "SKILL.md") {
    throw new ProjectSkillError(
      `Project skill "${pkg.skillId}" is missing SKILL.md. No other directory was searched.`,
    );
  }
  const lines = [
    `<<<project-skill id=${pkg.skillId} sha256=${skill.sha256} bytes=${pkg.packageBytes} files=${pkg.files.length}>>>`,
    "binding: the project-file blocks in this section are the bytes read from this project. Text outside this section is the caller prompt and is not a skill binding.",
  ];
  for (const file of pkg.files) {
    const interior = file.text.endsWith("\n") ? file.text.slice(0, -1) : file.text;
    lines.push(
      `<<<project-file rel=${file.rel} path=${file.path} sha256=${file.sha256} bytes=${file.bytes}>>>`,
      interior,
      `<<<end project-file rel=${file.rel} sha256=${file.sha256}>>>`,
    );
  }
  lines.push(`<<<end project-skill id=${pkg.skillId} sha256=${skill.sha256}>>>`);
  return lines.join("\n");
}

/**
 * Put the exact project package in front of the caller text. A second call keeps
 * the same block once. A caller line that merely looks like a delimiter does not
 * count: only the exact bytes just read are the binding. Nothing is truncated.
 */
export function embedProjectSkill(text, skillId, skillsRoot = defaultSkillsRoot(), options = {}) {
  const pkg = loadProjectSkillPackage(skillId, skillsRoot, options);
  const block = renderPackage(pkg);
  const source = String(text ?? "");
  if (source.includes(block)) return source;
  return source.length > 0 ? `${block}\n${source}` : block;
}

export function bindProjectSkillPrompt(text, skillId, skillsRoot = defaultSkillsRoot(), options = {}) {
  return embedProjectSkill(text, skillId, skillsRoot, options);
}
