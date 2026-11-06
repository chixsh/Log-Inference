import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import {
  classifyReportFetch,
  displayVerification,
  ENTRY_HEADING,
  impliedEntrypoint,
  isFullTimelineHeading,
  inlinePlain,
  parseReportMarkdown,
  recognizeLeadingSummary,
  resolveEvidenceHref,
  unrecordedEntryHint,
  type EvidenceContext,
} from "../src/lib/report-view";

const fixtureDir = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures");
const ae = fs.readFileSync(path.join(fixtureDir, "demo-report-ae.md"), "utf8");
const explicit = fs.readFileSync(path.join(fixtureDir, "demo-report-explicit.md"), "utf8");
const badMermaid = fs.readFileSync(path.join(fixtureDir, "demo-report-bad-mermaid.md"), "utf8");

const TASK = "11111111-1111-4111-8111-111111111111";

function ctx(partial?: Partial<EvidenceContext>): EvidenceContext {
  return {
    headingIds: partial?.headingIds ?? new Set(["a-硬事实"]),
    artifactNames: partial?.artifactNames ?? new Set(["verification.log", "result.json", "report.md"]),
    taskId: partial?.taskId ?? TASK,
  };
}

describe("U1 report display", () => {
  it("keeps a v1.2.2-style A–E report readable without a leading tier or path heading", () => {
    const parsed = parseReportMarkdown(ae);
    const headings = parsed.blocks
      .filter((block) => block.type === "heading")
      .map((block) => (block.type === "heading" ? inlinePlain(block.children) : ""));
    expect(headings).toEqual([
      "DEMO TEST DATA — U1 fixture",
      "A 硬事实",
      "B 推断",
      "C 缺口",
      "D 备选场景",
      "E 天花板",
    ]);
    expect(ae.includes("路径（期望 vs 观测）")).toBe(false);
    const plain = JSON.stringify(parsed.blocks);
    expect(plain).toContain("DEMO-HOP expected step");
    expect(plain).toContain("DEMO-HOP observed step");
    expect(plain).toContain("(A1)");
    expect(recognizeLeadingSummary(ae)).toEqual({ conclusion: "未提供", tier: "未提供" });
  });

  it("recognizes only an explicit leading conclusion line and never a system pass", () => {
    expect(recognizeLeadingSummary(explicit)).toEqual({
      conclusion: "DEMO fixture conclusion only",
      tier: "HIGH",
    });
    expect(recognizeLeadingSummary("# Later is not enough\n\n# Buried conclusion · MED\n")).toEqual({
      conclusion: "未提供",
      tier: "未提供",
    });
    expect(recognizeLeadingSummary("# Almost · HIGH extra")).toEqual({ conclusion: "未提供", tier: "未提供" });
    expect(recognizeLeadingSummary("# lower case · high")).toEqual({ conclusion: "未提供", tier: "未提供" });
    const shown = displayVerification({
      reportMarkdown: ae,
      taskStatus: "completed",
      resultJsonText: JSON.stringify({ status: "success", match: true, summary: "MATCH SUCCESS" }),
    });
    expect(shown).toEqual({ conclusion: "未提供", tier: "未提供", systemVerdict: "未提供" });
    const explicitShown = displayVerification({
      reportMarkdown: explicit,
      taskStatus: "stopped",
      resultJsonText: JSON.stringify({ status: "success", match: true }),
    });
    expect(explicitShown.systemVerdict).toBe("未提供");
    expect(explicitShown.tier).toBe("HIGH");
    expect(
      displayVerification({ reportMarkdown: null, taskStatus: "completed", resultJsonText: "{\"match\":true}" }).conclusion,
    ).toBe("未提供");
  });

  it("does not infer stub versus adapter from skill id", () => {
    expect(impliedEntrypoint("qwen3-72b-instruct")).toBe("v1-stub");
    expect(impliedEntrypoint("qwen3-32b-instruct")).toBe("v1-stub");
    expect(impliedEntrypoint("qwen2.5-coder-32b")).toBe("v1-stub");
    expect(impliedEntrypoint("grok-4.7")).toBe("acp-adapter");
    expect(impliedEntrypoint("grok-other")).toBe("acp-adapter");
    expect(impliedEntrypoint("qmodel_38max")).toBe("acp-adapter");
    expect(impliedEntrypoint("ota-scene-reconstruct")).toBe("v1-stub");
  });

  it("treats only the full-timeline heading as the tall diagram", () => {
    expect(isFullTimelineHeading("时序（完整）")).toBe(true);
    expect(isFullTimelineHeading(" 时序（完整） ")).toBe(true);
    expect(isFullTimelineHeading("时序")).toBe(false);
    expect(isFullTimelineHeading("要点时序")).toBe(false);
    expect(isFullTimelineHeading("要点时序图")).toBe(false);
    expect(isFullTimelineHeading("A 硬事实")).toBe(false);
  });

  it("describes model-name routing as an unrecorded inference", () => {
    expect(ENTRY_HEADING).toBe("入口未由接口记录");
    for (const status of ["completed", "stopped", "failed", "running"]) {
      expect(displayVerification({ reportMarkdown: null, taskStatus: status, resultJsonText: "{\"match\":true}" }).systemVerdict).toBe(
        "未提供",
      );
    }
    const qwen = unrecordedEntryHint("qwen3-72b-instruct");
    const grok = unrecordedEntryHint("grok-4.7");
    const empty = unrecordedEntryHint("");
    const skillShaped = unrecordedEntryHint("ota-scene-reconstruct");
    for (const hint of [qwen, grok, empty, skillShaped]) {
      expect(hint.text).toContain("不是本任务的执行记录");
      expect(hint.text).toContain("不能证明这些文件由 stub 写成");
      expect(hint.text).toContain("不能证明 SKILL.md 已加载或已执行");
      expect(hint.text).not.toContain("ACP adapter selected");
      expect(hint.text).not.toContain("V1 stub (simulated)");
      expect(hint.text).not.toContain("Execution provenance");
    }
    expect(qwen.ruleWouldInfer).toBe("v1-stub");
    expect(qwen.text).toContain("会对应 agent-stub.mjs");
    expect(grok.ruleWouldInfer).toBe("acp-adapter");
    expect(grok.text).toContain("会对应 agent-adapter.mjs");
    expect(empty.ruleWouldInfer).toBe("v1-stub");
    expect(skillShaped.ruleWouldInfer).toBe("v1-stub");
    expect(unrecordedEntryHint("qwen3-72b-instruct").text).toBe(qwen.text);
  });

  it("distinguishes a missing report from a fetch error and from loading", () => {
    expect(
      classifyReportFetch({ taskLoaded: false, artifactNames: null, httpStatus: null, networkError: false }),
    ).toBe("loading");
    expect(
      classifyReportFetch({
        taskLoaded: true,
        artifactNames: ["result.json"],
        httpStatus: null,
        networkError: false,
      }),
    ).toBe("absent");
    expect(
      classifyReportFetch({
        taskLoaded: true,
        artifactNames: ["report.md", "result.json"],
        httpStatus: 404,
        networkError: false,
      }),
    ).toBe("absent");
    expect(
      classifyReportFetch({
        taskLoaded: true,
        artifactNames: ["report.md"],
        httpStatus: 500,
        networkError: false,
      }),
    ).toBe("error");
    expect(
      classifyReportFetch({
        taskLoaded: true,
        artifactNames: ["report.md"],
        httpStatus: null,
        networkError: true,
      }),
    ).toBe("error");
    expect(
      classifyReportFetch({
        taskLoaded: true,
        artifactNames: ["report.md"],
        httpStatus: 200,
        networkError: false,
      }),
    ).toBe("present");
  });

  it("drops unsafe links and keeps only verifiable in-report or artifact targets", () => {
    const parsed = parseReportMarkdown(ae);
    const dests: string[] = [];
    const visit = (value: unknown): void => {
      if (!value || typeof value !== "object") return;
      if (Array.isArray(value)) {
        value.forEach(visit);
        return;
      }
      const node = value as { type?: string; dest?: string; children?: unknown; label?: unknown; lines?: unknown; items?: unknown; header?: unknown; rows?: unknown };
      if (node.type === "link" && node.dest) dests.push(node.dest);
      visit(node.children);
      visit(node.label);
      visit(node.lines);
      visit(node.items);
      visit(node.header);
      visit(node.rows);
    };
    visit(parsed.blocks);
    expect(dests).toContain("#a-硬事实");
    expect(dests).toContain("verification.log");
    expect(dests).toContain("javascript:alert(1)");
    expect(resolveEvidenceHref("javascript:alert(1)", ctx())).toBeNull();
    expect(dests).toContain("https://example.invalid/evidence");
    const serialized = JSON.stringify(parsed.blocks);
    expect(serialized).toContain("<script>alert(");
    expect(resolveEvidenceHref("#a-硬事实", ctx({ headingIds: parsed.headingIds }))).toBe("#a-硬事实");
    expect(resolveEvidenceHref("#not-a-heading", ctx({ headingIds: parsed.headingIds }))).toBeNull();
    expect(resolveEvidenceHref("verification.log", ctx())).toBe(
      `/api/v1/tasks/${TASK}/artifacts/verification.log`,
    );
    expect(resolveEvidenceHref("verification.log#L10", ctx())).toBeNull();
    expect(resolveEvidenceHref("missing.md", ctx())).toBeNull();
    expect(resolveEvidenceHref("javascript:alert(1)", ctx())).toBeNull();
    expect(resolveEvidenceHref("java\nscript:alert(1)", ctx())).toBeNull();
    expect(resolveEvidenceHref("https://example.invalid/evidence", ctx())).toBeNull();
    expect(resolveEvidenceHref("/api/v1/tasks/other/artifacts/report.md", ctx())).toBeNull();
    expect(resolveEvidenceHref("../result.json", ctx())).toBeNull();
    const imageReport = parseReportMarkdown("![alt](javascript:alert(1))\n");
    expect(JSON.stringify(imageReport.blocks)).not.toContain('"type":"link"');
    expect(JSON.stringify(imageReport.blocks)).toContain("javascript:alert(1)");
  });

  it("keeps a malformed mermaid fence as source and still parses the following sections", () => {
    const parsed = parseReportMarkdown(badMermaid);
    const fences = parsed.blocks.filter((block) => block.type === "fence");
    expect(fences).toHaveLength(2);
    expect(fences[1]).toMatchObject({ type: "fence", lang: "mermaid" });
    if (fences[1].type === "fence") {
      expect(fences[1].text).toContain("Note over DemoA,DemoB,DemoC");
      expect(fences[1].text).toContain("this is not mermaid");
    }
    const headings = parsed.blocks.filter((block) => block.type === "heading").map((block) => (block.type === "heading" ? block.id : ""));
    expect(headings).toContain("b-推断");
  });
});
