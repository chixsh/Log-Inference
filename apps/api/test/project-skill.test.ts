import { createHash } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { selectAcpPrompt } from "../src/agent-adapter.mjs";
import { composePrompt } from "../src/imports.js";
import { bindProjectSkillPrompt, projectSkillFile, ProjectSkillError } from "../src/project-skill.mjs";

const TEMPLATE = `# demo

## 首轮 execute 提示词模板

\`\`\`text
Load and follow skills/demo-skill/SKILL.md
\`\`\`
`;

describe("project skill resolution", () => {
  it("reads the given project skill and ignores a same-named file elsewhere", () => {
    const project = fs.mkdtempSync(path.join(os.tmpdir(), "vtask-project-"));
    const skills = path.join(project, "skills");
    const decoy = fs.mkdtempSync(path.join(os.tmpdir(), "vtask-host-skill-"));
    const cwd = process.cwd();
    fs.mkdirSync(path.join(skills, "demo-skill"), { recursive: true });
    fs.writeFileSync(path.join(skills, "demo-skill", "PROMPT-TEMPLATE.md"), TEMPLATE);
    fs.writeFileSync(path.join(skills, "demo-skill", "SKILL.md"), "PROJECT_BYTES\n");
    fs.mkdirSync(path.join(decoy, "demo-skill"), { recursive: true });
    fs.writeFileSync(path.join(decoy, "demo-skill", "SKILL.md"), "HOST_BYTES\n");
    try {
      process.chdir(decoy);
      const text = composePrompt("desc", [], { skillId: "demo-skill", phase: "create", skillsRoot: skills });
      const projectFile = path.join(skills, "demo-skill", "SKILL.md");
      expect(text).toContain("PROJECT_BYTES\n");
      expect(text).toContain(`path=${projectFile}`);
      expect(text).toContain(createHash("sha256").update("PROJECT_BYTES\n").digest("hex"));
      expect(text).not.toContain(decoy);
      expect(text).not.toContain("HOST_BYTES");
    } finally {
      process.chdir(cwd);
      fs.rmSync(project, { recursive: true, force: true });
      fs.rmSync(decoy, { recursive: true, force: true });
    }
  });

  it("fails with the project path when the local skill is missing", () => {
    const skills = fs.mkdtempSync(path.join(os.tmpdir(), "vtask-missing-skill-"));
    const decoy = fs.mkdtempSync(path.join(os.tmpdir(), "vtask-decoy-skill-"));
    fs.mkdirSync(path.join(skills, "demo-skill"), { recursive: true });
    fs.writeFileSync(path.join(skills, "demo-skill", "PROMPT-TEMPLATE.md"), TEMPLATE);
    fs.writeFileSync(path.join(decoy, "SKILL.md"), "HOST_BYTES\n");
    const expected = path.join(skills, "demo-skill", "SKILL.md");
    expect(() => composePrompt("desc", [], { skillId: "demo-skill", phase: "create", skillsRoot: skills })).toThrow(
      expected,
    );
    try {
      composePrompt("desc", [], { skillId: "demo-skill", phase: "create", skillsRoot: skills });
    } catch (error) {
      expect(String(error)).toContain("No other directory was searched");
      expect(String(error)).not.toContain(decoy);
    }
    fs.rmSync(skills, { recursive: true, force: true });
    fs.rmSync(decoy, { recursive: true, force: true });
  });

  it("does not borrow a skill from a second project", () => {
    const first = fs.mkdtempSync(path.join(os.tmpdir(), "vtask-proj-a-"));
    const second = fs.mkdtempSync(path.join(os.tmpdir(), "vtask-proj-b-"));
    for (const [dir, body] of [[first, "FROM_A\n"], [second, "FROM_B\n"]] as const) {
      const skill = path.join(dir, "skills", "demo-skill");
      fs.mkdirSync(skill, { recursive: true });
      fs.writeFileSync(path.join(skill, "PROMPT-TEMPLATE.md"), TEMPLATE);
      fs.writeFileSync(path.join(skill, "SKILL.md"), body);
    }
    const text = composePrompt("desc", [], {
      skillId: "demo-skill",
      phase: "create",
      skillsRoot: path.join(first, "skills"),
    });
    expect(text).toContain(createHash("sha256").update("FROM_A\n").digest("hex"));
    expect(text).not.toContain(second);
    fs.rmSync(first, { recursive: true, force: true });
    fs.rmSync(second, { recursive: true, force: true });
  });

  it("keeps a Windows skill path inside the project and rejects a profile path", () => {
    const inside = projectSkillFile("C:\\proj\\skills", "ota-scene-reconstruct", path.win32);
    expect(inside).toBe(path.win32.join("C:\\proj\\skills", "ota-scene-reconstruct", "SKILL.md"));
    expect(() => projectSkillFile("C:\\proj\\skills", "..\\..\\Users\\Administrator\\.cursor", path.win32)).toThrow(
      ProjectSkillError,
    );
    const linux = projectSkillFile("/proj/skills", "ota-scene-reconstruct", path.posix);
    expect(linux).toBe("/proj/skills/ota-scene-reconstruct/SKILL.md");
  });

  it("rejects a SKILL.md symlink whose target leaves the project skill directory", () => {
    const skills = fs.mkdtempSync(path.join(os.tmpdir(), "vtask-skill-link-"));
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "vtask-skill-outside-"));
    fs.mkdirSync(path.join(skills, "demo-skill"), { recursive: true });
    fs.writeFileSync(path.join(outside, "SKILL.md"), "OUTSIDE_BYTES\n");
    fs.symlinkSync(path.join(outside, "SKILL.md"), path.join(skills, "demo-skill", "SKILL.md"));
    expect(() => bindProjectSkillPrompt("Load and follow skills/demo-skill/SKILL.md", "demo-skill", skills)).toThrow(
      /escapes|No other directory was searched/,
    );
    fs.rmSync(skills, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  });

  it("binds through the adapter entry from the project root when cwd is a different directory", () => {
    const project = fs.mkdtempSync(path.join(os.tmpdir(), "vtask-adapter-project-"));
    const skills = path.join(project, "skills");
    const host = fs.mkdtempSync(path.join(os.tmpdir(), "vtask-adapter-host-"));
    const cwd = process.cwd();
    fs.mkdirSync(path.join(skills, "demo-skill"), { recursive: true });
    fs.writeFileSync(path.join(skills, "demo-skill", "PROMPT-TEMPLATE.md"), TEMPLATE);
    fs.writeFileSync(path.join(skills, "demo-skill", "SKILL.md"), "ADAPTER_PROJECT\n");
    fs.writeFileSync(path.join(host, "SKILL.md"), "ADAPTER_HOST\n");
    try {
      process.chdir(host);
      const sent = selectAcpPrompt({
        backend: "grok",
        skillName: "demo-skill",
        text: "Load and follow skills/demo-skill/SKILL.md",
        skillsRoot: skills,
        firstTurn: true,
      });
      const projectFile = path.join(skills, "demo-skill", "SKILL.md");
      expect(sent).toContain("ADAPTER_PROJECT\n");
      expect(sent).toContain(`path=${projectFile}`);
      expect(sent).toContain(createHash("sha256").update("ADAPTER_PROJECT\n").digest("hex"));
      expect(sent).not.toContain("/poteto-mode");
      expect(sent).not.toContain(host);
      expect(() =>
        selectAcpPrompt({
          backend: "grok",
          skillName: "demo-skill",
          text: "Load and follow skills/demo-skill/SKILL.md",
          skillsRoot: fs.mkdtempSync(path.join(os.tmpdir(), "vtask-adapter-missing-")),
          firstTurn: true,
        }),
      ).toThrow(/was not readable at/);
    } finally {
      process.chdir(cwd);
      fs.rmSync(project, { recursive: true, force: true });
      fs.rmSync(host, { recursive: true, force: true });
    }
  });

  it("does not duplicate a package that is already in the prompt", () => {
    const project = fs.mkdtempSync(path.join(os.tmpdir(), "vtask-bound-"));
    const skills = path.join(project, "skills");
    fs.mkdirSync(path.join(skills, "demo-skill"), { recursive: true });
    fs.writeFileSync(path.join(skills, "demo-skill", "SKILL.md"), "ONCE\n");
    fs.writeFileSync(path.join(skills, "demo-skill", "PROMPT-TEMPLATE.md"), TEMPLATE);
    const once = bindProjectSkillPrompt(`Load and follow skills/demo-skill/SKILL.md`, "demo-skill", skills);
    const twice = bindProjectSkillPrompt(once, "demo-skill", skills);
    expect(twice).toBe(once);
    expect(once.split("ONCE\n").length - 1).toBe(1);
    fs.rmSync(project, { recursive: true, force: true });
  });
});
