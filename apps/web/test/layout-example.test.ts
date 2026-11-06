import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const examples = path.join(root, "skills/ota-scene-reconstruct/examples");

function fenceBody(markdown: string, heading: string): string {
  const at = markdown.indexOf(heading);
  const start = markdown.indexOf("```mermaid\n", at);
  const end = markdown.indexOf("\n```", start + 10);
  return markdown.slice(start + "```mermaid\n".length, end);
}

function edges(body: string): string[] {
  return body
    .split("\n")
    .map((line) => line.trim())
    .filter((line) => line.includes("->>") || line.includes("-->>") || line.startsWith("Note over "));
}

describe("v1.2.4 presentation wording stays consistent", () => {
  const files = [
    "skills/ota-scene-reconstruct/SKILL.md",
    "skills/ota-scene-reconstruct/PROMPT-TEMPLATE.md",
    "skills/ota-scene-reconstruct/GOLDEN.md",
    "skills/ota-scene-reconstruct/RULES-INDEX.md",
    "docs/report-format.md",
  ].map((rel) => fs.readFileSync(path.join(root, rel), "utf8"));

  it("names the key diagram ### 要点时序图 and keeps the v1.2.3 prompt fence keys", () => {
    for (const text of files) {
      expect(text).toContain("### 要点时序图");
      expect(text).not.toMatch(/### 要点时序(?!图)/);
    }
    const prompt = files[1];
    expect(prompt).toContain("Hard inequalities every run");
    expect(prompt).toContain("cancel success ≠ IDLE");
    expect(prompt).toContain("DRAFT v1.2.4");
    expect(prompt).toContain("```text");
    const skill = files[0];
    expect(skill.indexOf("### 要点时序图")).toBeGreaterThan(skill.indexOf("### 关键时间线"));
    expect(skill.indexOf("### 依据")).toBeGreaterThan(skill.indexOf("### 要点时序图"));
  });
});

describe("hand-reflow of the same 8766 report", () => {
  const original = fs.readFileSync(path.join(examples, "a19g-8766-original.md"), "utf8");
  const preview = fs.readFileSync(path.join(examples, "a19g-8766-hand-reflow.md"), "utf8");
  const appendix = preview.split("<!--APPENDIX-START-->\n")[1].split("<!--APPENDIX-END-->\n")[0];
  const beforeAppendix = preview.split("## 附录")[0];
  const prose = beforeAppendix
    .split("## 正文")[1]
    .replace(/```mermaid[\s\S]*?```/g, "");

  it("keeps the evidence appendix identical except the full-diagram heading", () => {
    const originalEvidence = original.slice(original.indexOf("## 路径（期望 vs 观测）"));
    expect(appendix.replace("### 时序（完整）\n", "### 时序\n")).toBe(originalEvidence);
    expect(appendix).toContain("### 时序（完整）");
    expect(appendix).not.toContain("### 时序\n");
  });

  it("keeps literal ## headings and the original evidence", () => {
    for (const heading of [
      "## 路径（期望 vs 观测）",
      "## A 硬事实",
      "## B 推断",
      "## C 缺口",
      "## D 备选场景",
      "## E 天花板",
      "## 下一包",
    ]) {
      expect(appendix).toContain(heading);
    }
    expect(appendix).toContain("| E | X | C | K | **档** |");
    expect(appendix).toContain("Waitting TransferState Idle / Current Transferring   14:45:07.255–14:50:12  x306");
    expect(appendix).toContain("**A9 · E1 不是切任务**");
    expect(appendix).toContain("participant IDC");
    expect(appendix).toContain("participant CSM");
    expect(appendix).toContain("├─ D1 VP 态无 IDLE 出口                         MED");
    expect(appendix).toContain("└─ D4 等待积压出队打乱切任务顺序                   LOW");
  });

  it("uses one plain-language H1, short meta, and one diagram sentence", () => {
    const h1s = preview.split("\n").filter((line) => line.startsWith("# "));
    expect(h1s).toEqual([
      "# 新任务切到车上之后，主控接受了取消，但直到日志结束都没有回到空闲。 · HIGH",
    ]);
    const side = preview.split("<!--APPENDIX-END-->")[1];
    const longVerdict =
      "新任务 …8766 进入 VEHICLEPACKAGE_TRANSFERRING 后 cancel 被接受，UCM 至日志结束未回 IDLE，OTAC 持续 Waitting TransferState Idle / Current Transferring · HIGH";
    expect(beforeAppendix).not.toContain(longVerdict);
    expect(side).toContain(longVerdict);
    expect(side).toContain("R-GAP-15");
    expect(side).toContain("16299");
    expect(side).toContain("档位说明：HIGH 只覆盖本句的 UCM 未回 IDLE");
    expect(beforeAppendix).toContain("| taskId / 战役 | 本次 …8766；同包其他任务仅作对照（详附录A） |");
    expect(beforeAppendix).not.toContain("同一次任务");
    expect(beforeAppendix).toContain("| 时间窗 + 时区依据 | 2026-10-06 14:32–14:50（UTC+8） |");
    expect(beforeAppendix).toContain("| 模式 | 有题 |");
    expect(beforeAppendix).toContain("| 包内模块 | 车端客户端、主控、刷写、座舱 |");
    const lead = beforeAppendix.split("### 要点时序图")[1].split("```mermaid")[0].trim();
    expect(lead.split("\n").filter((line) => line.trim())).toEqual([
      "这次是切到新任务后开始传车辆包，取消被接受，然后一直没有回到空闲。",
    ]);
    const order = ["### 结论", "### 关键时间线", "### 要点时序图", "### 依据", "### 还不确定", "### 下一步"];
    let pos = -1;
    for (const heading of order) {
      const at = beforeAppendix.indexOf(heading);
      expect(at).toBeGreaterThan(pos);
      pos = at;
    }
    expect(prose).not.toContain("R-GAP");
    expect(prose).not.toContain("E/X/C/K");
    expect(prose).not.toContain("H-CANCEL");
    expect(prose).not.toContain("D-ACCEPT");
    expect(prose).not.toContain("VEHICLEPACKAGE_TRANSFERRING");
    expect(prose).not.toContain("这里不另写");
    expect(prose).not.toContain("DoCancel");
    expect(prose).not.toContain("participant IDC");
    expect(prose).not.toContain("participant CSM");
    expect(preview.indexOf("## 追溯")).toBeGreaterThan(preview.indexOf("<!--APPENDIX-END-->"));
    expect(preview.indexOf("## 旁注")).toBeGreaterThan(preview.indexOf("<!--APPENDIX-END-->"));
    expect(preview.startsWith("> 人工版式示例")).toBe(true);
  });

  it("maps each plain label to one existing full-diagram event", () => {
    const full = edges(fenceBody(appendix, "### 时序（完整）"));
    const key = edges(fenceBody(beforeAppendix, "### 要点时序图"));
    const table = preview.split("## 追溯")[1];
    const rows = table
      .split("\n")
      .filter((line) => line.startsWith("| ") && !line.includes("---") && !line.includes("图上的话"))
      .map((line) => line.split("|").slice(1, -1).map((cell) => cell.trim()));
    expect(rows).toHaveLength(key.length);
    expect(key.length).toBeLessThan(full.length);
    const fullParticipants = new Set(
      fenceBody(appendix, "### 时序（完整）")
        .split("\n")
        .filter((line) => line.trim().startsWith("participant "))
        .map((line) => line.trim().split(/\s+/)[1]),
    );
    const keyParticipants = fenceBody(beforeAppendix, "### 要点时序图")
      .split("\n")
      .filter((line) => line.trim().startsWith("participant "))
      .map((line) => line.trim().split(/\s+/)[1]);
    for (const name of keyParticipants) expect(fullParticipants.has(name)).toBe(true);
    const used: number[] = [];
    for (const [index, row] of rows.entries()) {
      const [, label, evidence, direction, quoted] = row;
      expect(evidence).toMatch(/^A\d+$/);
      expect(key[index].startsWith(direction + ":")).toBe(true);
      expect(key[index].slice(direction.length + 1).trim()).toBe(label);
      const sourceLine = quoted.replace(/^`|`$/g, "");
      const hit = full.indexOf(sourceLine);
      expect(hit).toBeGreaterThanOrEqual(0);
      expect(sourceLine.startsWith(direction + ":")).toBe(true);
      expect(hit).toBeGreaterThan(used.at(-1) ?? -1);
      used.push(hit);
      if (sourceLine.includes("DoCancel success")) {
        expect(label).toBe("取消接口返回成功");
        expect(label).not.toMatch(/整单|整个任务|取消完成|取消已完成|刷写成功/);
        expect(direction).toBe("FA-->>UCM");
      }
      if (direction.startsWith("Note over")) {
        expect(key[index].startsWith("Note over ")).toBe(true);
        expect(key[index].includes("->>")).toBe(false);
      }
    }
  });
});
