import { createHash } from "node:crypto";
import { Readable } from "node:stream";
import { fileURLToPath } from "node:url";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { selectAcpPrompt } from "../src/agent-adapter.mjs";
import { composePrompt, spoolUpload } from "../src/imports.js";
import { makeStack, waitFor, SAMPLE_TASK, type TestStack } from "./helpers.js";

const IMPORT = {
  filename: "bug.log",
  path: "/data/task/imports/bug.log",
  size: 12050,
  sha256: "ab".repeat(32),
};

const LEGACY = `short description\n\nIMPORT path=/data/task/imports/bug.log bytes=12050 sha256=${"ab".repeat(32)}\n`;
const OTA_SKILL_FILE = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  "../../../skills/ota-scene-reconstruct/SKILL.md",
);

function makeSkills(): { project: string; skills: string } {
  const project = fs.mkdtempSync(path.join(os.tmpdir(), "vtask-proj-"));
  const skills = path.join(project, "skills");
  fs.mkdirSync(skills);
  return { project, skills };
}

function writeSkill(root: string, id: string, markdown: string, skillBody = "PROJECT_SKILL_BODY\n"): void {
  const dir = path.join(root, id);
  fs.mkdirSync(dir, { recursive: true });
  fs.writeFileSync(path.join(dir, "PROMPT-TEMPLATE.md"), markdown);
  fs.writeFileSync(path.join(dir, "SKILL.md"), skillBody);
}

const DEMO_TEMPLATE = `# demo

## 描述模板

\`\`\`text
现象：{一句话症状}
\`\`\`

## 首轮 execute 提示词模板

\`\`\`text
Load and follow skills/demo-skill/SKILL.md
Hard inequalities every run:
1) busy ≠ unreachable
## A 硬事实
\`\`\`

## later

\`\`\`text
NOT_THE_SPINE
\`\`\`
`;

describe("composePrompt", () => {
  it("keeps legacy text when the skill has no execute template", () => {
    expect(composePrompt("short description", [IMPORT])).toBe(LEGACY);
    expect(composePrompt("short description", [])).toBe("short description");
    expect(() =>
      composePrompt("short description", [IMPORT], { skillId: "verify-ota-flow", phase: "create" }),
    ).toThrow(/verify-ota-flow/);
    expect(() =>
      composePrompt("short description", [IMPORT], { skillId: "../demo-skill", phase: "create" }),
    ).toThrow(/not a project-relative skill id/);
  });

  it("uses the execute fence as the spine and folds in description plus IMPORT lines", () => {
    const { project, skills: root } = makeSkills();
    writeSkill(root, "demo-skill", DEMO_TEMPLATE);
    const text = composePrompt("禁言失败后进度一直 0", [IMPORT], {
      skillId: "demo-skill",
      phase: "create",
      skillsRoot: root,
    });
    expect(text).toContain("Skill: demo-skill");
    expect(text).toContain("Task description (hypothesis entrance only, R-GAP-15):");
    expect(text).toContain("禁言失败后进度一直 0");
    const skillFile = path.join(root, "demo-skill", "SKILL.md");
    expect(text).toContain("PROJECT_SKILL_BODY\n");
    expect(text).toContain(`path=${skillFile}`);
    expect(text).toContain(createHash("sha256").update("PROJECT_SKILL_BODY\n").digest("hex"));
    expect(text).toContain("Load and follow skills/demo-skill/SKILL.md");
    expect(text).toContain("busy ≠ unreachable");
    expect(text).toContain("## A 硬事实");
    expect(text).toContain(`IMPORT path=${IMPORT.path} bytes=${IMPORT.size} sha256=${IMPORT.sha256}`);
    expect(text).toContain("现象：{一句话症状}");
    const caller = text.slice(text.lastIndexOf("<<<end project-skill"));
    expect(caller).toContain("busy ≠ unreachable");
    expect(caller).not.toContain("NOT_THE_SPINE");

    writeSkill(root, "english-skill", "## execute-template\n\n```text\nENGLISH_FENCE_BODY\n```\n");
    const english = composePrompt("desc", [], { skillId: "english-skill", phase: "create", skillsRoot: root });
    expect(english).toContain("Skill: english-skill");
    expect(english).toContain("ENGLISH_FENCE_BODY");
    expect(english).toContain("desc");
    fs.rmSync(project, { recursive: true, force: true });
  });

  it("keeps the caller text when the template file has no execute fence and still inlines the package", () => {
    const { project, skills: root } = makeSkills();
    writeSkill(root, "demo-skill", "## 描述模板\n\n```text\n现象：{症状}\n```\n");
    const text = composePrompt("short description", [IMPORT], {
      skillId: "demo-skill",
      phase: "create",
      skillsRoot: root,
    });
    expect(text).toContain("PROJECT_SKILL_BODY\n");
    expect(text).toContain(`IMPORT path=${IMPORT.path} bytes=${IMPORT.size} sha256=${IMPORT.sha256}`);
    const caller = text.slice(text.lastIndexOf("<<<end project-skill"));
    expect(caller).toContain("short description");
    expect(caller).not.toContain("Skill: demo-skill");
    fs.rmSync(project, { recursive: true, force: true });
  });

  it("does not follow a template symlink outside the skill directory", () => {
    const { project, skills: root } = makeSkills();
    const outside = fs.mkdtempSync(path.join(os.tmpdir(), "vtask-outside-skill-"));
    fs.writeFileSync(
      path.join(outside, "PROMPT-TEMPLATE.md"),
      "## 首轮 execute\n\n```text\nSECRET_TEMPLATE\n```\n",
    );
    const skillDir = path.join(root, "linked-skill");
    fs.mkdirSync(skillDir);
    fs.writeFileSync(path.join(skillDir, "SKILL.md"), "LOCAL_SKILL\n");
    fs.symlinkSync(path.join(outside, "PROMPT-TEMPLATE.md"), path.join(skillDir, "PROMPT-TEMPLATE.md"));
    expect(() =>
      composePrompt("short description", [], { skillId: "linked-skill", phase: "create", skillsRoot: root }),
    ).toThrow(/escapes|No other directory was searched/);
    try {
      composePrompt("short description", [], { skillId: "linked-skill", phase: "create", skillsRoot: root });
    } catch (error) {
      expect(String(error)).not.toContain("SECRET_TEMPLATE");
    }
    fs.rmSync(project, { recursive: true, force: true });
    fs.rmSync(outside, { recursive: true, force: true });
  });

  it("keeps a follow-up prompt and only composes when that prompt is empty", () => {
    const { project, skills: root } = makeSkills();
    writeSkill(root, "demo-skill", DEMO_TEMPLATE);
    const follow = composePrompt("请补一份 OTAM 日志", [IMPORT], {
      skillId: "demo-skill",
      phase: "execute",
      skillsRoot: root,
      emptyPromptHypothesis: "禁言失败后进度一直 0",
    });
    expect(follow).toContain("请补一份 OTAM 日志");
    expect(follow).toContain("PROJECT_SKILL_BODY");
    expect(follow).toContain(`IMPORT path=${IMPORT.path} bytes=${IMPORT.size} sha256=${IMPORT.sha256}`);
    expect(follow).not.toContain("/poteto-mode");

    const skipped = composePrompt("  ", [IMPORT], {
      skillId: "demo-skill",
      phase: "execute",
      skillsRoot: root,
      emptyPromptHypothesis: "禁言失败后进度一直 0",
    });
    expect(skipped).toContain("Skill: demo-skill");
    expect(skipped).toContain("禁言失败后进度一直 0");
    expect(skipped).toContain(`path=${path.join(root, "demo-skill", "SKILL.md")}`);
    expect(skipped).toContain(`IMPORT path=${IMPORT.path}`);

    const later = composePrompt("", [IMPORT], {
      skillId: "demo-skill",
      phase: "execute",
      skillsRoot: root,
    });
    expect(later).toContain("PROJECT_SKILL_BODY");
    expect(later).toContain(`IMPORT path=${IMPORT.path} bytes=${IMPORT.size} sha256=${IMPORT.sha256}`);
    expect(later).not.toContain("/poteto-mode");
    fs.rmSync(project, { recursive: true, force: true });
  });

  it("loads the shipped ota-scene-reconstruct execute fence", () => {
    const text = composePrompt("无问题描述", [IMPORT], {
      skillId: "ota-scene-reconstruct",
      phase: "create",
    });
    expect(text).toContain("Skill: ota-scene-reconstruct");
    expect(text).toContain("无问题描述");
    const skillFile = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../skills/ota-scene-reconstruct/SKILL.md");
    expect(text).toContain(`path=${path.resolve(skillFile)}`);
    expect(text).toContain(fs.readFileSync(skillFile, "utf8").slice(0, 40));
    expect(text).toContain(createHash("sha256").update(fs.readFileSync(skillFile)).digest("hex"));
    expect(text).toContain("<<<project-file rel=docs/domain/ota-scene-reconstruct/OTA-SCENE-RECONSTRUCT-SPEC-v1.md");
    expect(text).toContain("<<<project-file rel=skills/ota-scene-reconstruct/GOLDEN.md");
    expect(text).toContain("<<<project-file rel=skills/ota-scene-reconstruct/RULES-INDEX.md");
    expect(text).not.toContain("<<<project-file rel=docs/Prompt-Templates.md");
    expect(text).not.toContain("<<<project-file rel=docs/domain/ota-scene-reconstruct/samples/");
    expect(text).toContain("hypothesis entrance only (R-GAP-15)");
    expect(text).toContain("busy ≠ unreachable");
    expect(text).toContain("## E 天花板");
    expect(text).toContain(`IMPORT path=${IMPORT.path} bytes=${IMPORT.size} sha256=${IMPORT.sha256}`);
    expect(text).toContain("## 描述模板（Create → description）");
    expect(text).toContain("现象：{一句话症状");
    expect(text).toContain("盲样模式（R-GAP-18）");
    expect(text.indexOf("现象：{一句话症状")).toBeLessThan(text.indexOf("Hard inequalities every run:"));
    expect(text).not.toContain("不要改代码");
    expect(text).not.toContain("[ 主技能 ]");
    expect(text).not.toContain("/poteto-mode");
    expect(text).not.toContain("/verify-");
  });

  it("sends a skill-owned template unchanged and does not wrap it as the pstack prompt", () => {
    const text = composePrompt("禁言失败后进度一直 0", [IMPORT], {
      skillId: "ota-scene-reconstruct",
      phase: "create",
    });
    const sent = selectAcpPrompt({
      backend: "grok",
      skillName: "ota-scene-reconstruct",
      text,
      firstTurn: true,
    });
    expect(sent).toBe(text);
    expect(sent).toContain("busy ≠ unreachable");
    expect(sent).toContain("现象：{一句话症状");
    expect(sent).not.toContain("不要改代码");
    expect(sent).not.toContain("[ 主技能 ]");

    const { project, skills: root } = makeSkills();
    writeSkill(root, "demo-skill", DEMO_TEMPLATE);
    const owned = selectAcpPrompt({
      backend: "qoder",
      skillName: "demo-skill",
      text: "already composed",
      skillsRoot: root,
      firstTurn: true,
    });
    expect(owned).toContain("already composed");
    expect(owned).toContain("PROJECT_SKILL_BODY");
    expect(owned).not.toContain("/poteto-mode");
    expect(owned).not.toContain("/pstack:poteto-mode");
    expect(owned).not.toContain("/verify-");
    const follow = selectAcpPrompt({
      backend: "grok",
      skillName: "demo-skill",
      text: "follow",
      skillsRoot: root,
      firstTurn: false,
    });
    expect(follow).toContain("follow");
    expect(follow).toContain("PROJECT_SKILL_BODY");
    expect(follow).not.toContain("/poteto-mode");
    fs.rmSync(project, { recursive: true, force: true });
  });
});

describe("orchestrator create compose", () => {
  let stack: TestStack;

  afterEach(async () => {
    await stack?.close();
  });

  it("sends a skill-bound first prompt and leaves later execute text alone", async () => {
    stack = makeStack();
    const body = Buffer.from("ALPHA_LOG_LINE\n");
    const staged = await spoolUpload(Readable.from([body]));
    staged.filename = "scene.log";
    const created = await stack.orch.create(
      {
        description: "禁言失败后进度一直 0",
        skill: "ota-scene-reconstruct",
        model: SAMPLE_TASK.model,
      },
      staged,
    );
    expect(created).toMatchObject({ status: "created", skill: "ota-scene-reconstruct", model: SAMPLE_TASK.model });

    await waitFor(() => stack.store.getTask(created.task_id)?.busy === false);
    const sessionPath = path.join(stack.dir, created.task_id, "session-state.json");
    const readPrompts = () =>
      (
        JSON.parse(fs.readFileSync(sessionPath, "utf8")) as { prompts: Array<{ text: string }> }
      ).prompts;
    const first = readPrompts()[0]?.text ?? "";
    const stored = path.join(stack.dir, created.task_id, "imports", "scene.log");
    expect(first).toContain("Skill: ota-scene-reconstruct");
    expect(first).toContain("禁言失败后进度一直 0");
    expect(first).toContain(`path=${OTA_SKILL_FILE}`);
    expect(first).toContain("Task description is a hypothesis entrance only (R-GAP-15)");
    expect(first).toContain("## A 硬事实");
    expect(first).toContain("现象：{一句话症状");
    expect(first).toContain("Hard inequalities every run:");
    expect(first).toContain(`IMPORT path=${fs.realpathSync(stored)} bytes=${body.length} sha256=`);
    expect(first).not.toContain("ALPHA_LOG_LINE");
    expect(first).not.toContain("不要改代码");
    expect(first).not.toContain("[ 主技能 ]");

    const executed = await stack.orch.execute(created.task_id, { prompt: "请补一份 OTAM 日志" });
    expect(executed.accepted).toBe(true);
    expect(executed.container_id).toBe(created.container_id);
    await waitFor(() => {
      const task = stack.store.getTask(created.task_id);
      return Boolean(task && !task.busy && task.execution_count === 2);
    });
    const second = readPrompts()[1]?.text ?? "";
    expect(second).toContain("请补一份 OTAM 日志");
    expect(second).toContain("<<<project-skill id=ota-scene-reconstruct");
    expect(second).toContain("# Skill: ota-scene-reconstruct");
    expect(second).not.toContain("/poteto-mode");
    expect(second).not.toContain("/pstack:poteto-mode");
  });

  it("composes the first prompt on POST /api/v1/tasks", async () => {
    stack = makeStack();
    const res = await stack.app.inject({
      method: "POST",
      url: "/api/v1/tasks",
      payload: {
        description: "禁言失败后进度一直 0",
        skill: "ota-scene-reconstruct",
        model: SAMPLE_TASK.model,
      },
    });
    expect(res.statusCode).toBe(201);
    const created = res.json() as { task_id: string; status: string; skill: string };
    expect(created).toMatchObject({ status: "created", skill: "ota-scene-reconstruct" });
    await waitFor(() => stack.store.getTask(created.task_id)?.busy === false);
    const session = JSON.parse(
      fs.readFileSync(path.join(stack.dir, created.task_id, "session-state.json"), "utf8"),
    ) as { prompts: Array<{ text: string }> };
    const first = session.prompts[0]?.text ?? "";
    expect(first).toContain("Skill: ota-scene-reconstruct");
    expect(first).toContain("禁言失败后进度一直 0");
    expect(first).toContain(`path=${OTA_SKILL_FILE}`);
    expect(first).toContain("## E 天花板");
    expect(first).not.toMatch(/^IMPORT path=\S+ bytes=\d+ sha256=[a-f0-9]{64}$/m);

    const follow = await stack.app.inject({
      method: "POST",
      url: `/api/v1/tasks/${created.task_id}/execute`,
      payload: { prompt: "只看跟进，不要换模板" },
    });
    expect(follow.statusCode).toBe(202);
    await waitFor(() => {
      const task = stack.store.getTask(created.task_id);
      return Boolean(task && !task.busy && task.execution_count === 2);
    });
    const second = JSON.parse(fs.readFileSync(path.join(stack.dir, created.task_id, "session-state.json"), "utf8")) as {
      prompts: Array<{ text: string }>;
    };
    expect(second.prompts[1]?.text).toContain("只看跟进，不要换模板");
    expect(second.prompts[1]?.text).toContain("<<<project-skill id=ota-scene-reconstruct");
  });

  it("rejects a missing project package before any prompt is stored", async () => {
    stack = makeStack();
    await expect(stack.orch.create({ ...SAMPLE_TASK, skill: "verify-ota-flow" })).rejects.toMatchObject({
      statusCode: 400,
    });
    expect(fs.readdirSync(stack.dir)).toEqual([]);
    expect(stack.models.calls).toHaveLength(0);
  });

  it("composes a blank first execute from the task description and leaves a later blank prompt alone", async () => {
    stack = makeStack();
    const created = await stack.orch.create({
      description: "禁言失败后进度一直 0",
      skill: "ota-scene-reconstruct",
      model: SAMPLE_TASK.model,
    });
    await waitFor(() => stack.store.getTask(created.task_id)?.busy === false);
    await stack.orch.execute(created.task_id, { prompt: " " });
    await waitFor(() => {
      const task = stack.store.getTask(created.task_id);
      return Boolean(task && !task.busy && task.execution_count === 2);
    });
    const sessionPath = path.join(stack.dir, created.task_id, "session-state.json");
    const readPrompts = () =>
      (JSON.parse(fs.readFileSync(sessionPath, "utf8")) as { prompts: Array<{ text: string }> }).prompts;
    const second = readPrompts()[1]?.text ?? "";
    expect(second).toContain("Skill: ota-scene-reconstruct");
    expect(second).toContain("禁言失败后进度一直 0");
    expect(second).toContain(`path=${OTA_SKILL_FILE}`);

    await stack.orch.execute(created.task_id, { prompt: " " });
    await waitFor(() => {
      const task = stack.store.getTask(created.task_id);
      return Boolean(task && !task.busy && task.execution_count === 3);
    });
    expect(readPrompts()[2]?.text ?? "").toContain("<<<project-skill id=ota-scene-reconstruct");
    expect(readPrompts()[2]?.text ?? "").toContain("# Skill: ota-scene-reconstruct");
  });
});
