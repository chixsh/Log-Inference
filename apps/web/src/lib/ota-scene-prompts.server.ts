import fs from "node:fs";
import path from "node:path";
import { parseOtaScenePromptTemplate, type OtaScenePromptTemplates } from "@/lib/ota-scene-prompts";

const RELATIVE = path.join("skills", "ota-scene-reconstruct", "PROMPT-TEMPLATE.md");

/** Read the skill prompt template. Import this only from Server Components. */
export function loadOtaScenePromptTemplates(): OtaScenePromptTemplates {
  const file = resolvePromptTemplatePath();
  return parseOtaScenePromptTemplate(fs.readFileSync(file, "utf8"));
}

function resolvePromptTemplatePath(): string {
  const candidates = [
    path.resolve(process.cwd(), "..", "..", RELATIVE),
    path.resolve(process.cwd(), RELATIVE),
  ];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) return candidate;
  }
  throw new Error(`Could not find ${RELATIVE} from ${process.cwd()}`);
}
