export class ProjectSkillError extends Error {
  constructor(message: string);
}

export function projectRootFromModule(moduleUrl?: string): string;

export function defaultSkillsRoot(moduleUrl?: string): string;

export function projectSkillFile(
  skillsRoot: string,
  skillId: string,
  pathApi?: Pick<typeof import("node:path"), "resolve" | "relative" | "isAbsolute">,
): string;

export function projectRelativeFile(
  projectRoot: string,
  ref: string,
  pathApi?: Pick<typeof import("node:path"), "resolve" | "relative" | "isAbsolute">,
): string;

export function readProjectSkill(
  skillId: string,
  skillsRoot?: string,
): {
  skillsRoot: string;
  projectRoot: string;
  skillId: string;
  skillFile: string;
  sha256: string;
  bytes: number;
};

export interface ProjectSkillFile {
  name: string;
  rel: string;
  path: string;
  sha256: string;
  bytes: number;
  text: string;
}

export interface ProjectSkillPackage {
  skillId: string;
  skillsRoot: string;
  projectRoot: string;
  files: ProjectSkillFile[];
  packageBytes: number;
}

export function loadProjectSkillPackage(
  skillId: string,
  skillsRoot?: string,
  options?: { maxBytes?: number | null },
): ProjectSkillPackage;

export function projectSkillAvailable(skillId: string, skillsRoot?: string): boolean;

export function listProjectSkills(
  skillsRoot?: string,
  metadata?: { id: string; label?: string; summary?: string }[],
): { id: string; label: string; summary: string }[];

export function embedProjectSkill(
  text: string,
  skillId: string,
  skillsRoot?: string,
  options?: { maxBytes?: number | null },
): string;

export function bindProjectSkillPrompt(
  text: string,
  skillId: string,
  skillsRoot?: string,
  options?: { maxBytes?: number | null },
): string;
