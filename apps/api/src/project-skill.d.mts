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

export function bindProjectSkillPrompt(text: string, skillId: string, skillsRoot?: string): string;
