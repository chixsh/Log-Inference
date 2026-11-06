import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SKILL_ID_PATTERN = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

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

export function readProjectSkill(skillId, skillsRoot = defaultSkillsRoot()) {
  const root = path.resolve(skillsRoot);
  const skillFile = projectSkillFile(root, skillId);
  if (!fs.existsSync(skillFile) || !fs.statSync(skillFile).isFile()) {
    throw new ProjectSkillError(
      `Project skill "${skillId}" was not readable at ${skillFile}. No other directory was searched.`,
    );
  }
  const realRoot = fs.realpathSync(root);
  const realDir = fs.realpathSync(path.dirname(skillFile));
  const realFile = fs.realpathSync(skillFile);
  if (!realDir.startsWith(realRoot + path.sep) || !realFile.startsWith(realDir + path.sep)) {
    throw new ProjectSkillError(
      `Project skill "${skillId}" escapes ${root}. No other directory was searched.`,
    );
  }
  const bytes = fs.readFileSync(realFile);
  return {
    skillsRoot: realRoot,
    projectRoot: path.dirname(realRoot),
    skillId,
    skillFile: realFile,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    bytes: bytes.length,
  };
}

function replaceUnboundSkillPath(text, relative, absolute) {
  let out = "";
  let index = 0;
  const prefixLength = absolute.length - relative.length;
  while (index < text.length) {
    const at = text.indexOf(relative, index);
    if (at < 0) {
      out += text.slice(index);
      break;
    }
    const start = at - prefixLength;
    if (start >= 0 && text.slice(start, at + relative.length) === absolute) {
      out += text.slice(index, at + relative.length);
      index = at + relative.length;
      continue;
    }
    out += text.slice(index, at) + absolute;
    index = at + relative.length;
  }
  return out;
}

/**
 * Rewrite `skills/<id>/SKILL.md` to the project file that was actually read.
 * A second call is a no-op. A missing project file throws; nothing else is opened.
 */
export function bindProjectSkillPrompt(text, skillId, skillsRoot = defaultSkillsRoot()) {
  const relative = `skills/${skillId}/SKILL.md`;
  if (!String(text ?? "").includes(relative)) return text;
  const skill = readProjectSkill(skillId, skillsRoot);
  const bound = replaceUnboundSkillPath(text, relative, skill.skillFile);
  if (bound.includes(`sha256: ${skill.sha256}`)) return bound;
  return `${bound}\n\nProject skill file: ${skill.skillFile}\nsha256: ${skill.sha256}\nbytes: ${skill.bytes}\n`;
}
