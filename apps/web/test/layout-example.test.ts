import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const examples = path.join(root, "skills/ota-scene-reconstruct/examples");

describe("hand-reflow of the same 8766 report", () => {
  const original = fs.readFileSync(path.join(examples, "a19g-8766-original.md"), "utf8");
  const preview = fs.readFileSync(path.join(examples, "a19g-8766-hand-reflow.md"), "utf8");
  const appendix = preview.split("<!--APPENDIX-START-->\n")[1].split("<!--APPENDIX-END-->\n")[0];
  const business = preview.split("## 附录")[0];

  it("keeps the appendix identical except the full-diagram heading", () => {
    expect(appendix.replace("### 时序（完整）\n", "### 时序\n")).toBe(original);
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
  });

  it("puts plain body and one shorter diagram before the appendix", () => {
    expect(preview.startsWith("# 人工版式示例")).toBe(true);
    expect(business).toContain("### 结论");
    expect(business).toContain("### 要点时序");
    expect(business).not.toContain("R-GAP");
    expect(business).not.toContain("E/X/C/K");
    expect(business).not.toContain("H-CANCEL");
    expect(business).not.toContain("D-ACCEPT");
    expect(business).not.toContain("VEHICLEPACKAGE_TRANSFERRING");
    expect(business).not.toContain("participant IDC");
    expect(business).not.toContain("participant CSM");
    expect(preview.indexOf("## 追溯")).toBeGreaterThan(preview.indexOf("<!--APPENDIX-END-->"));
  });
});
