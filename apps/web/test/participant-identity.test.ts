import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { buildDiagramSrcdoc, renderPeleDiagram } from "../src/lib/pele-diagram";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const examples = path.join(root, "skills/ota-scene-reconstruct/examples");
const original = fs.readFileSync(path.join(examples, "customer-report-original.md"), "utf8");
const manual = fs.readFileSync(path.join(examples, "customer-report-parent-lanes-manual.md"), "utf8");
const SKIP = "（无足够 A 硬事实时序，跳过 mermaid）";

type IdentityKind = "component" | "context";

function normalizedLanes(rows: { name: string; kind: IdentityKind; parent: string }[]): string[] {
  const lanes = new Set<string>();
  for (const row of rows) {
    lanes.add(row.kind === "component" ? row.name : row.parent);
  }
  return [...lanes].sort();
}

function fence(markdown: string, heading: string): string {
  const at = markdown.indexOf(heading);
  const start = markdown.indexOf("```mermaid\n", at);
  const end = markdown.indexOf("\n```", start + 10);
  return markdown.slice(start + "```mermaid\n".length, end);
}

function lines(body: string): string[] {
  return body.split("\n").map((line) => line.trim()).filter(Boolean);
}

function facts(text: string): Record<string, string> {
  const start = text.search(/^A1\. /m);
  const end = text.search(/^### 时序/m);
  const chunk = text.slice(start, end);
  const out: Record<string, string> = {};
  for (const bit of chunk.split(/\n(?=A\d+\. )/)) {
    const match = bit.match(/^(A\d+)\. /);
    if (match) out[match[1]] = bit.trim();
  }
  return out;
}

function section(text: string, start: string, end: string): string {
  return text.split(start)[1].split(end)[0].trim();
}

describe("participant identity is normalized before a diagram is counted", () => {
  it("does not let context aliases or a shared pid create lifelines", () => {
    expect(normalizedLanes([
      { name: "HWUM", kind: "context", parent: "FAS" },
      { name: "UDSI", kind: "context", parent: "FAS" },
      { name: "HWIM", kind: "context", parent: "FAS" },
      { name: "FASotam", kind: "context", parent: "FAS" },
    ])).toEqual(["FAS"]);
    expect(normalizedLanes([
      { name: "FAS", kind: "component", parent: "FAS" },
      { name: "CSM", kind: "component", parent: "CSM" },
      { name: "UDSI", kind: "context", parent: "FAS" },
    ])).toEqual(["CSM", "FAS"]);
    const underTwo = normalizedLanes([{ name: "UDSI", kind: "context", parent: "FAS" }]).length < 2;
    expect(underTwo).toBe(true);
    expect(SKIP).toBe("（无足够 A 硬事实时序，跳过 mermaid）");
  });

  it("states the same rule in the spec, skill, prompt, and golden", () => {
    const spec = fs.readFileSync(path.join(root, "docs/domain/ota-scene-reconstruct/OTA-SCENE-RECONSTRUCT-SPEC-v1.md"), "utf8");
    const skill = fs.readFileSync(path.join(root, "skills/ota-scene-reconstruct/SKILL.md"), "utf8");
    const prompt = fs.readFileSync(path.join(root, "skills/ota-scene-reconstruct/PROMPT-TEMPLATE.md"), "utf8");
    const golden = fs.readFileSync(path.join(root, "skills/ota-scene-reconstruct/GOLDEN.md"), "utf8");
    for (const text of [spec, skill, prompt, golden]) {
      expect(text).toContain(SKIP);
      expect(text).toContain("CTID");
    }
    expect(spec).toContain("不得把 CTID/上下文别名直接列为泳道");
    expect(skill.indexOf("Before any sequence diagram")).toBeLessThan(skill.indexOf("Coverage diagram"));
    expect(prompt).toContain("DRAFT v1.2.4");
    expect(prompt).toContain("DRAFT v1.2.5");
  });
});

describe("manual parent-lane example, not a regeneration", () => {
  const full = fence(manual, "### 时序（完整）");
  const key = fence(manual, "### 要点时序图");

  it("keeps A1–A17, the H1, and the conclusion byte-for-byte", () => {
    const left = facts(original);
    const right = facts(manual);
    expect(new Set(Object.keys(left))).toEqual(new Set(Array.from({ length: 17 }, (_, i) => `A${i + 1}`)));
    for (const id of Object.keys(left)) expect(right[id]).toBe(left[id]);
    expect(manual.split("\n")[0]).toBe(original.split("\n")[0]);
    expect(section(manual, "### 结论\n", "### 关键时间线")).toBe(section(original, "### 结论\n", "### 关键时间线"));
    expect(manual).toContain("非 Skill / 非模型重生成");
  });

  it("uses only FAS and CSM notes, and covers A1–A14 while naming the A15–A17 omission", () => {
    for (const body of [full, key]) {
      expect(body).not.toMatch(/->>|-->>/);
      expect(body).not.toContain("box ");
      expect(body).not.toMatch(/^participant (?!FAS$|CSM$)/m);
      for (const banned of ["participant HWUM", "participant UDSI", "participant HWIM", "participant FASotam"]) {
        expect(body).not.toContain(banned);
      }
    }
    const preface = manual.slice(manual.indexOf("### 时序（完整）"), manual.indexOf("```mermaid", manual.indexOf("### 时序（完整）")));
    expect(preface).toContain("A15");
    expect(preface).toContain("A16");
    expect(preface).toContain("A17");
    for (let n = 1; n <= 14; n += 1) expect(full).toContain(`A${n}`);
    expect(full).not.toContain("A15");
    const a5 = lines(full).find((line) => line.includes("A5"));
    expect(a5).toBe("Note over FAS: 07:51:50–07:52:15 getInventoryResult 多次返回 code 51（多个离散记录，与诊断时段重叠）（A5）");
    const a2 = lines(full).find((line) => line.includes("A2"));
    const a3 = lines(full).find((line) => line.includes("A3"));
    expect(a2).toContain("22 f1 89");
    expect(a2).not.toContain("22 f1 87");
    expect(a3).toContain("22 f1 87");
    expect(lines(full).find((line) => line.includes("收到正响应"))).toContain("ParseUds0x22Response callback in");
    const a12 = lines(full).filter((line) => line.includes("A12"));
    expect(a12.length).toBeGreaterThan(0);
    for (const line of a12) expect(line.startsWith("Note over FAS:")).toBe(true);
    const a14 = "Note over CSM: 08:33:01 对 0x0761 诊断有收发；ParseUds0x22Response callback in/out 成对；独立对照，非 FAS 调用（A14）";
    expect(lines(full)).toContain(a14);
    expect(a14).not.toContain("ParseUds0x22Response 发送");
    expect(full).not.toContain("FAS->>CSM");
    expect(full).not.toContain("CSM->>FAS");
  });

  it("maps key observations onto full observations by endpoint and A id, not by label text", () => {
    const fullNotes = lines(full).filter((line) => line.startsWith("Note over "));
    const keyNotes = lines(key).filter((line) => line.startsWith("Note over "));
    const used: number[] = [];
    for (const note of keyNotes) {
      const endpoint = note.slice(0, note.indexOf(":"));
      const ids = [...note.matchAll(/A(\d+)/g)].map((match) => match[1]);
      expect(ids.length).toBeGreaterThan(0);
      const time = note.match(/\d{2}:\d{2}(?::\d{2})?/)?.[0];
      const hit = fullNotes.findIndex((source, index) => {
        if (used.includes(index)) return false;
        if (!source.startsWith(endpoint)) return false;
        if (!ids.every((id) => new RegExp(`A${id}(?!\\d)`).test(source))) return false;
        return time ? source.includes(time) : true;
      });
      expect(hit).toBeGreaterThan(used.at(-1) ?? -1);
      used.push(hit);
      expect(note).not.toBe(fullNotes[hit]);
    }
    const keyIds = keyNotes.flatMap((note) => [...note.matchAll(/A(\d+)/g)].map((match) => Number(match[1])));
    expect(new Set(keyIds)).toEqual(new Set([4, 10, 11, 12, 14]));
    const keyA11 = keyNotes.find((line) => line.includes("A11"));
    const keyA12 = keyNotes.find((line) => line.includes("A12"));
    expect(keyA11).toBe("Note over FAS: 08:33:05 install ×8 返回 code 0；注册回调后未见 SendData（A11）");
    expect(keyA11).not.toContain("getUpdateMode");
    expect(keyA12).toBe("Note over FAS: 08:33:07 起至日志末尾 getUpdateProgress progress 0（A12）");
    expect(keyA12).not.toContain("can't find ecu_id");
    expect(keyNotes).toContain("Note over CSM: 08:33:01 诊断有收发；ParseUds0x22Response callback in/out 成对；独立对照，非 FAS 调用（A14）");
    expect(manual).toContain("FASotam");
    expect(manual).toContain("不是已证实的 CTID 原字符串，也**不是**车外 OTA Master");
    expect(manual).toContain("是否独立子组件未知");
  });

  it("renders both corrected fences with Pele 1.13.0", () => {
    for (const [name, body] of [["key", key], ["full", full]] as const) {
      const drawn = renderPeleDiagram(body, `pid${name}`);
      expect(drawn.mermaidType).toBe("sequence");
      expect(drawn.svg.trim().startsWith("<svg")).toBe(true);
      const srcdoc = buildDiagramSrcdoc(drawn.svg);
      expect(srcdoc).toContain("default-src 'none'");
      expect(srcdoc).not.toContain("allow-scripts");
      expect(srcdoc).toContain(drawn.svg);
    }
  });
});

describe("mirrored bytes stay the architect files", () => {
  it("matches the four delivered hashes and leaves the v1.2.4 companions", () => {
    const expectHash = (rel: string, hex: string) => {
      const bytes = fs.readFileSync(path.join(root, rel));
      expect(createHash("sha256").update(bytes).digest("hex")).toBe(hex);
    };
    expectHash("docs/domain/ota-scene-reconstruct/OTA-SCENE-RECONSTRUCT-SPEC-v1.md", "2860242f86260d2739dda841d9148c7764827bafd42cd058229d9560051494fc");
    expectHash("docs/domain/ota-scene-reconstruct/SPEC-v1.2.5-participant-delta.md", "965e4991ccedec47deafa0b4dca9c089a462fd7104456ddc14c9a12c5fc2aad2");
    expectHash("skills/ota-scene-reconstruct/examples/customer-report-parent-lanes-manual.md", "96e70baf5723d0cca54b4e93aa3bdd5a10294fa78b80d379d86563765dfc5dbb");
    expectHash("skills/ota-scene-reconstruct/examples/customer-report-original.md", "e86346b3fc4a07bab952c6f8a67d64d96919007f2db5b7f9d93bada727358668");
    expectHash("docs/domain/ota-scene-reconstruct/SPEC-v1.2.4-presentation-delta.md", "2866e7725f2c61aac2dd357848db4e9758bb582d9f89efd7f02350187b90c2f2");
    expectHash("docs/domain/ota-scene-reconstruct/report-v1.2.4-layout-skeleton.md", "38c9520f83e8b693a0a162cab99c9894deb2bc37c94cf0954e8d10a5b47d0201");
  });
});
