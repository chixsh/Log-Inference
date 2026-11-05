/** Catalog id. Create Task selects this from the skill dropdown; it is not a slash command. */
export const OTA_SCENE_RECONSTRUCT_SKILL_ID = "ota-scene-reconstruct";

export interface OtaScenePromptTemplates {
  /** Fenced text under 「描述模板」 section A. */
  descriptionA: string;
  /** Fenced text under 「描述模板」 section B (blind). */
  descriptionB: string;
  /** Fenced text under 「首轮 execute」. */
  execute: string;
}

const SECTIONS = [
  {
    key: "descriptionA",
    start: "### A. 有缺陷/现象（常规）",
    end: "### B. 无问题描述（盲样）",
  },
  {
    key: "descriptionB",
    start: "### B. 无问题描述（盲样）",
    end: "## 首轮 execute 提示词模板",
  },
  {
    key: "execute",
    start: "## 首轮 execute 提示词模板",
    end: "## 建议落地位置",
  },
] as const;

/**
 * Pull the three ```text fences out of skills/ota-scene-reconstruct/PROMPT-TEMPLATE.md.
 * The markdown file stays the source; callers must not keep a second copy of the wording.
 */
export function parseOtaScenePromptTemplate(markdown: string): OtaScenePromptTemplates {
  const templates = {} as OtaScenePromptTemplates;
  for (const section of SECTIONS) {
    templates[section.key] = fencedText(sliceSection(markdown, section.start, section.end), section.start);
  }
  return templates;
}

function sliceSection(markdown: string, startHeading: string, endHeading: string): string {
  const start = markdown.indexOf(startHeading);
  if (start < 0) {
    throw new Error(`PROMPT-TEMPLATE.md is missing heading ${startHeading}`);
  }
  const end = markdown.indexOf(endHeading, start + startHeading.length);
  if (end < 0) {
    throw new Error(`PROMPT-TEMPLATE.md is missing heading ${endHeading}`);
  }
  return markdown.slice(start, end);
}

function fencedText(section: string, heading: string): string {
  const match = section.match(/```text\r?\n([\s\S]*?)\r?\n```/);
  if (!match?.[1]) {
    throw new Error(`PROMPT-TEMPLATE.md is missing a text fence after ${heading}`);
  }
  return match[1];
}
