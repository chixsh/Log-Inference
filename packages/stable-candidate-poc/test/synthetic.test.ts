import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { GenerateCandidates } from "../src/index.js";
import type { ExplicitScope, GenerateOk, LogicalBudget, RunConfig } from "../src/types.js";
import { oracle } from "./oracle.js";

function line(index: number, uptime: number, payload: string, extra?: { pid?: number; apid?: string; ecu?: string }): string {
  const second = String(index).padStart(2, "0");
  const pid = extra?.pid ?? 100;
  const apid = extra?.apid ?? "FAS";
  const ecu = extra?.ecu ?? "SYN";
  return `${index} 2026/01/01 00:00:${second}.000000 ${uptime.toFixed(4)} 1 ${ecu} ${apid} CT ${pid} log info verbose 1 ${payload}`;
}

function run(lines: string[], config?: RunConfig, scope?: ExplicitScope, budget?: LogicalBudget, files?: { name: string; lines: string[] }[]): GenerateOk {
  const bundleFiles = files
    ? files.map((file) => ({ name: file.name, bytes: Buffer.from(file.lines.join("\n")) }))
    : [{ name: "synthetic.log", bytes: Buffer.from(lines.join("\n")) }];
  const result = GenerateCandidates({ files: bundleFiles, config }, scope, budget);
  expect(result.status).not.toBe("err");
  return result as GenerateOk;
}

function activities(result: GenerateOk) {
  return result.semantic.roots.filter((root) => root.kind === "ActivityEpisode");
}

function bound(result: GenerateOk) {
  return activities(result).filter((root) => root.status === "BOUND");
}

function started(result: GenerateOk) {
  return result.semantic.judge.filter((item) => item.proposition === "flash_started");
}

describe("synthetic boundaries", () => {
  it("F-DISC-PERSIST-BOOT keeps one episode across uptime reset", () => {
    const result = run([
      "# SYNTHETIC F-DISC-PERSIST-BOOT",
      line(1, 40, "ProcessSwPackage, subTransferId: A"),
      line(2, 2, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03 subTransferId: A"),
    ]);
    expect(bound(result)).toHaveLength(1);
    expect(bound(result)[0]?.device_epochs).toEqual([0, 1]);
    expect(result.semantic.roots.filter((root) => root.kind === "DeviceEpoch").length).toBeGreaterThanOrEqual(2);
    expect(bound(result)[0]?.process_epochs).toHaveLength(2);
  });

  it("F-DISC-TRUE-REUSE splits a new life after an explicit terminal even with the same task", () => {
    const result = run([
      "# SYNTHETIC F-DISC-TRUE-REUSE",
      line(1, 10, "ProcessSwPackage, subTransferId: A taskId: T"),
      line(2, 11, "TURN TO IDLE STATE subTransferId: A taskId: T"),
      line(3, 12, "ProcessSwPackage, subTransferId: A taskId: T"),
    ]);
    const episodes = bound(result).filter((root) => root.activity_id === "A");
    expect(episodes).toHaveLength(2);
    expect(episodes.map((root) => root.life).sort()).toEqual([0, 1]);
    expect(episodes.every((root) => root.task === "T")).toBe(true);
  });

  it("F-DISC-CHECK-KEEP does not cancel the existing activity", () => {
    const result = run([
      "# SYNTHETIC F-DISC-CHECK-KEEP",
      line(1, 10, "ProcessSwPackage, subTransferId: A taskId: T1"),
      line(2, 11, "****** 暂无新版本 ！！！***** taskId: T1"),
    ]);
    expect(bound(result)).toHaveLength(1);
    expect(bound(result)[0]?.closed).toBe(false);
    expect(result.semantic.roots.filter((root) => root.kind === "CheckInvocation")).toHaveLength(1);
    const install = result.semantic.active.find((item) => item.node === "H-INSTALL");
    expect(install?.applicability).toBe("applicable");
    expect(result.semantic.excluded.find((item) => item.node === "H-INSTALL")).toBeUndefined();
  });

  it("F-DISC-ATTEMPT-RETRY counts two attempts and ignores a retry plan", () => {
    const result = run([
      "# SYNTHETIC F-DISC-ATTEMPT-RETRY",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, "RETRY_BEGIN correlator:a1 result:fail subTransferId: A"),
      line(3, 12, "RETRY_BEGIN correlator:a2 subTransferId: A"),
      line(4, 13, "retry plan only subTransferId: A"),
    ]);
    expect(bound(result)).toHaveLength(1);
    expect(bound(result)[0]?.attempts).toEqual(["a1", "a2"]);
  });

  it("does not hard-merge on task text alone", () => {
    const result = run([
      "# SYNTHETIC task-not-hard-eq",
      line(1, 10, "ProcessSwPackage, subTransferId: A taskId: T"),
      line(2, 11, "ProcessSwPackage, subTransferId: B taskId: T"),
    ]);
    expect(bound(result)).toHaveLength(2);
  });

  it("does not invent a bound episode when the begin correlator is missing", () => {
    const result = run([
      "# SYNTHETIC missing-boundary",
      line(1, 10, "taskId: T ProcessSwPackage, subTransferId:"),
      line(2, 11, "taskId: T ProcessSwPackage, subTransferId:"),
    ]);
    expect(bound(result)).toHaveLength(0);
    expect(activities(result)).toHaveLength(1);
    expect(activities(result)[0]?.status).toBe("PARTIAL");
    expect(activities(result)[0]?.reasons).toContain("begin_missing_correlator");
  });

  it("collapses headless steps into one symbolic root", () => {
    const lines = ["# SYNTHETIC headless-steps"];
    for (let i = 1; i <= 5; i += 1) lines.push(line(i, 10 + i, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03"));
    const result = run(lines);
    expect(bound(result)).toHaveLength(0);
    expect(activities(result)).toHaveLength(1);
    expect(activities(result)[0]?.evidence).toHaveLength(5);
    expect(started(result).every((item) => item.verdict !== "TRUE")).toBe(true);
  });

  it("keeps a hard equality/inequality conflict instead of dropping an edge", () => {
    const result = run([
      "# SYNTHETIC conflict",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, "HARD_NEQ activity A subTransferId: A"),
    ]);
    const conflict = activities(result).filter((root) => root.status === "CONFLICT");
    expect(conflict).toHaveLength(1);
    expect(conflict[0]?.evidence.length).toBeGreaterThanOrEqual(2);
    expect(started(result).every((item) => item.verdict === "UNKNOWN")).toBe(true);
    expect(result.semantic.conflicts.length).toBeGreaterThan(0);
  });
});

describe("H-INSTALL judgement", () => {
  function alphaLines(): string[] {
    return [
      "# SYNTHETIC F-TFU-TRUE-alpha",
      line(1, 10, "ProcessSwPackage, subTransferId: A taskId: T"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"requestBase":{"taskId":"T"},"nodeAddress":"0x16e2"} subTransferId: A retryTimes: 3'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
      line(4, 13, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03 subTransferId: A"),
    ];
  }

  it("F-TFU-TRUE-alpha and F-ALPHA-REUSE close alpha without initiated", () => {
    const result = run(alphaLines());
    const row = started(result).find((item) => item.verdict === "TRUE");
    expect(row?.verdict).toBe(oracle.trueAlpha.verdict);
    expect(result.semantic.active.find((item) => item.slot_id === row?.slot_id)?.branch).toBe(oracle.trueAlpha.branch);
    expect(result.semantic.gates).not.toContain("R-GAP-02");
    expect(result.semantic.full_check_pass).toBe(false);
    expect(result.semantic.full_catalog_covered).toBe(false);
    expect(result.semantic.catalog_not_compiled).toContain("H-CHECK");
  });

  it("F-TFU-TRUE-beta closes beta without Accept", () => {
    const result = run([
      "# SYNTHETIC F-TFU-TRUE-beta",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, "ProcessSwPackage initiated in fa subTransferId: A"),
      line(3, 12, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 2103 subTransferId: A"),
    ]);
    const row = started(result).find((item) => item.verdict === "TRUE");
    expect(row?.verdict).toBe(oracle.trueBeta.verdict);
    expect(result.semantic.active.find((item) => item.slot_id === row?.slot_id)?.branch).toBe("beta");
  });

  it("does not treat Cancel initiated in fa or routine 2101 as the beta leaves", () => {
    const result = run([
      "# SYNTHETIC not-beta-homonym",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, "[INFO]Cancel initiated in fa subTransferId: A"),
      line(3, 12, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 01 subTransferId: A"),
    ]);
    expect(started(result).some((item) => item.verdict === "TRUE")).toBe(false);
  });

  it("F-TFU-UNK-ACCEPT stays UNKNOWN and keeps R-GAP-02", () => {
    const result = run([
      "# SYNTHETIC F-TFU-UNK-ACCEPT",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x16e2","taskId":"T"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
    ]);
    expect(started(result).map((item) => item.verdict)).toContain(oracle.acceptOnly.verdict);
    expect(started(result).every((item) => item.verdict !== "FALSE")).toBe(true);
    expect(result.semantic.gates).toContain(oracle.acceptOnly.gate);
    expect(result.semantic.detections.some((item) => item.startsWith("D-SILENCE:ACCEPT"))).toBe(true);
  });

  it("F-TFU-FALSE-IFACE rejects only the call proposition", () => {
    const result = run([
      "# SYNTHETIC F-TFU-FALSE-IFACE",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x16e2"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":"POC_REJECT","message":"no"} subTransferId: A'),
    ]);
    expect(result.semantic.judge.some((item) => item.proposition === "iface_accepted" && item.verdict === oracle.ifaceFalse.verdict)).toBe(true);
    expect(started(result).every((item) => item.verdict !== "FALSE")).toBe(true);
  });

  it("F-TFU-NOT-NEG does not turn a sent 2103 with a negative response into parent FALSE", () => {
    const result = run([
      "# SYNTHETIC F-TFU-NOT-NEG",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x16e2"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
      line(4, 13, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03 subTransferId: A"),
      line(5, 14, "SendData ta: 0x16e2 payload: 7F 31 22 subTransferId: A"),
    ]);
    expect(started(result).some((item) => item.verdict === "TRUE")).toBe(true);
    expect(started(result).every((item) => item.verdict !== "FALSE")).toBe(true);
  });

  it("does not splice a decimal nodeAddress accept with a same-target 10 02", () => {
    const result = run([
      "# SYNTHETIC decimal-node",
      line(1, 10, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":1893}'),
      line(2, 11, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."}'),
      line(3, 12, "| SendData sa: 0x0e02 ta: 0x0765 size: 2 payload: 10 02"),
    ]);
    expect(started(result).every((item) => item.verdict !== "TRUE")).toBe(true);
    expect(result.semantic.gates).toContain("R-GAP-02");
    expect(result.semantic.weak_domains.some((item) => item.key === "target:0x0765" && item.root_ids.length === 2)).toBe(true);
  });

  it("F-CROSS-SCOPE does not splice leaves", () => {
    const result = run([
      "# SYNTHETIC F-CROSS-SCOPE",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x1111"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
      line(4, 13, "ProcessSwPackage, subTransferId: B"),
      line(5, 14, "| SendData sa: 0x0e02 ta: 0x2222 size: 4 payload: 31 01 21 03 subTransferId: B"),
    ]);
    expect(started(result).every((item) => item.verdict !== "TRUE")).toBe(true);
  });

  it("F-CCU-GAP keeps the rule gap and does not hard-false a missing 2103", () => {
    const result = run([
      "# SYNTHETIC F-CCU-GAP",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x004F"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
    ]);
    expect(started(result).every((item) => item.verdict === oracle.ccuNotFalse.verdict)).toBe(true);
    expect(result.semantic.gates).toContain(oracle.ccuNotFalse.gate);
    expect(result.semantic.completeness.rule_coverage_complete).toBe(false);
  });

  it("Accept plus only a 10 02 send is not alpha, including on CCU", () => {
    const result = run([
      "# SYNTHETIC accept-plus-1002",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x004f"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
      line(4, 13, "| SendData sa: 0x0e02 ta: 0x004F size: 2 payload: 10 02 subTransferId: A"),
    ]);
    expect(started(result).every((item) => item.verdict === "UNKNOWN")).toBe(true);
    expect(started(result).every((item) => item.verdict !== "FALSE")).toBe(true);
    const leaves = result.semantic.active.find((item) => item.node === "H-INSTALL")?.leaf_counts ?? {};
    expect(leaves.RealFlashRequest).toBeUndefined();
    expect(leaves.EcuProgSession).toBeUndefined();
    expect(leaves.SessionControlRequest).toBe(1);
    expect(result.semantic.gates).toContain("R-GAP-02");
    expect(result.semantic.gates).toContain("RULE_GAP:CCU-H-INSTALL-UDS");
  });

  it("closes alpha from a received 50 02 without renaming it to a flash request", () => {
    const result = run([
      "# SYNTHETIC session-entered",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x16e2"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
      line(4, 13, "| ReceiveProxyMessage sa: 0x16e2 ta: 0x0e02 size: 2 payload: 50 02 subTransferId: A"),
    ]);
    const row = started(result).find((item) => item.verdict === "TRUE");
    expect(row?.reason).toBe("alpha_closed");
    const leaves = result.semantic.active.find((item) => item.slot_id === row?.slot_id)?.leaf_counts ?? {};
    expect(leaves.EcuProgSession).toBe(1);
    expect(leaves.RealFlashRequest).toBeUndefined();
    expect(result.semantic.gates).not.toContain("R-GAP-02");
  });

  it("does not close alpha from a 2103 positive response alone", () => {
    const result = run([
      "# SYNTHETIC accept-plus-71",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x16e2"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
      line(4, 13, "| ReceiveProxyMessage sa: 0x16e2 ta: 0x0e02 size: 4 payload: 71 01 21 03 subTransferId: A"),
    ]);
    expect(started(result).every((item) => item.verdict === "UNKNOWN")).toBe(true);
    const leaves = result.semantic.active.find((item) => item.node === "H-INSTALL")?.leaf_counts ?? {};
    expect(leaves.Uds2103Response).toBe(1);
    expect(leaves.RealFlashRequest).toBeUndefined();
  });

  it("closes beta from initiated plus the 2103 response without Accept", () => {
    const result = run([
      "# SYNTHETIC beta-response",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, "ProcessSwPackage initiated in fa subTransferId: A"),
      line(3, 12, "| ReceiveProxyMessage sa: 0x16e2 ta: 0x0e02 size: 4 payload: 71 01 21 03 subTransferId: A"),
    ]);
    const row = started(result).find((item) => item.verdict === "TRUE");
    expect(result.semantic.active.find((item) => item.slot_id === row?.slot_id)?.branch).toBe("beta");
    const leaves = result.semantic.active.find((item) => item.slot_id === row?.slot_id)?.leaf_counts ?? {};
    expect(leaves.Uds2103Response).toBe(1);
    expect(leaves.Accept).toBeUndefined();
    expect(leaves.RealFlashRequest).toBeUndefined();
  });

  it("keeps one 2103 send usable as both the alpha request and the beta send", () => {
    const beta = run([
      "# SYNTHETIC predicate-reuse",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, "ProcessSwPackage initiated in fa subTransferId: A"),
      line(3, 12, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03 subTransferId: A"),
    ]);
    const row = started(beta).find((item) => item.verdict === "TRUE");
    const leaves = beta.semantic.active.find((item) => item.slot_id === row?.slot_id)?.leaf_counts ?? {};
    expect(beta.semantic.active.find((item) => item.slot_id === row?.slot_id)?.branch).toBe("beta");
    expect(leaves.Uds2103Request).toBe(1);
    expect(leaves.RealFlashRequest).toBe(1);
  });

  it("does not hard-bind an accept when two install requests are still open", () => {
    const result = run([
      "# SYNTHETIC ambiguous-install",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x1111"} subTransferId: A'),
      line(3, 12, "ProcessSwPackage, subTransferId: B"),
      line(4, 13, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x2222"} subTransferId: B'),
      line(5, 14, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."}'),
      line(6, 15, "| SendData sa: 0x0e02 ta: 0x2222 size: 4 payload: 31 01 21 03 subTransferId: B"),
    ]);
    expect(started(result).every((item) => item.verdict !== "TRUE")).toBe(true);
    expect(result.semantic.install_pairing_ambiguous).toHaveLength(1);
    expect(result.semantic.install_pairing_ambiguous[0]?.candidates).toHaveLength(2);
  });

  it("binds a concurrent accept when the response names one open request", () => {
    const result = run([
      "# SYNTHETIC unique-correlator",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x1111"} subTransferId: A'),
      line(3, 12, "ProcessSwPackage, subTransferId: B"),
      line(4, 13, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x2222"} subTransferId: B'),
      line(5, 14, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: B'),
      line(6, 15, "| SendData sa: 0x0e02 ta: 0x2222 size: 4 payload: 31 01 21 03 subTransferId: B"),
    ]);
    const closed = started(result).filter((item) => item.verdict === "TRUE");
    expect(closed).toHaveLength(1);
    expect(result.semantic.active.find((item) => item.slot_id === closed[0]?.slot_id)?.branch).toBe("alpha");
    expect(result.semantic.install_pairing_ambiguous).toEqual([]);
    expect(started(result).filter((item) => item.verdict === "UNKNOWN").length).toBeGreaterThan(0);
  });

  it("keeps an authorized unseen target when the task was already observed", () => {
    const result = run(
      [
        "# SYNTHETIC unseen-target",
        line(1, 10, "ProcessSwPackage, subTransferId: A taskId: SEEN"),
        line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x1111","taskId":"SEEN"} subTransferId: A'),
        line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
      ],
      undefined,
      { tasks: ["SEEN"], targets: ["0x1111", "0x9999"] },
    );
    expect(result.semantic.roots.some((root) => root.id === "sym:unobserved|SEEN|0x9999")).toBe(true);
    expect(result.semantic.active.some((item) => item.applicability === "unknown")).toBe(true);
    const seen = result.semantic.roots.find((root) => root.activity_id === "A");
    expect(seen?.targets).toEqual(["0x1111"]);
    expect(seen?.evidence.some((item) => item.includes("0x9999"))).toBe(false);
  });

  it("does not close the parent from halves of two attempts", () => {
    const result = run([
      "# SYNTHETIC cross-attempt",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x16e2"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
      line(4, 13, "RETRY_BEGIN correlator:a2 subTransferId: A"),
      line(5, 14, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03 subTransferId: A correlator:a2"),
    ]);
    expect(started(result).every((item) => item.verdict !== "TRUE")).toBe(true);
    expect(result.semantic.roots.find((root) => root.activity_id === "A")?.attempts).toContain("a2");
  });

  it("F-ACT-A and F-ACT-B differ when the early-stop config is set", () => {
    const lines = [
      "# SYNTHETIC F-ACT",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x16e2"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
      line(4, 13, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03 subTransferId: A"),
    ];
    const open = run(lines);
    const stopped = run(lines, { ipdsBatteryEarlyStop: true });
    const openNodes = open.semantic.active.map((item) => item.node).sort();
    const stoppedNodes = stopped.semantic.active.map((item) => item.node).sort();
    expect(openNodes).not.toEqual(stoppedNodes);
    expect(stopped.semantic.excluded.some((item) => item.reason === "early_stop:ipds_battery")).toBe(true);
    expect(stopped.semantic.active.some((item) => item.node === "H-INSTALL-FAIL-RETURN")).toBe(true);
    expect(open.semantic.active.some((item) => item.node === "H-INSTALL")).toBe(true);
  });

  it("F-ACT-ALL-EXCL empties active only with an explicit disable config", () => {
    const result = run(
      [
        "# SYNTHETIC all-excluded",
        line(1, 10, "ProcessSwPackage, subTransferId: A"),
        line(2, 11, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03 subTransferId: A"),
      ],
      { disableAllCompiled: true },
    );
    expect(result.semantic.active).toEqual([]);
    expect(result.semantic.excluded.length).toBeGreaterThan(0);
    expect(result.semantic.excluded.every((item) => item.reason === "config_disabled")).toBe(true);
  });

  it("keeps an authorized but unobserved task slot", () => {
    const result = run(
      [
        "# SYNTHETIC explicit-scope",
        line(1, 10, "ProcessSwPackage, subTransferId: A taskId: SEEN"),
      ],
      undefined,
      { tasks: ["SEEN", "UNSEEN"] },
    );
    expect(result.semantic.roots.some((root) => root.id.includes("UNSEEN"))).toBe(true);
    expect(result.semantic.active.some((item) => item.applicability === "unknown")).toBe(true);
  });
});

describe("stability and vacuity", () => {
  it("repeats a fixed input and survives file reordering", () => {
    const alpha = [
      "# SYNTHETIC reorder-a",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03 subTransferId: A"),
    ];
    const beta = [
      "# SYNTHETIC reorder-b",
      line(1, 10, "ProcessSwPackage, subTransferId: B"),
      line(2, 11, "ProcessSwPackage initiated in fa subTransferId: B"),
    ];
    const first = run([], undefined, undefined, undefined, [
      { name: "b.log", lines: beta },
      { name: "a.log", lines: alpha },
    ]);
    const second = run([], undefined, undefined, undefined, [
      { name: "a.log", lines: alpha },
      { name: "b.log", lines: beta },
    ]);
    const again = run([], undefined, undefined, undefined, [
      { name: "a.log", lines: alpha },
      { name: "b.log", lines: beta },
    ]);
    expect(JSON.stringify(first.semantic)).toBe(JSON.stringify(second.semantic));
    expect(JSON.stringify(again.semantic)).toBe(JSON.stringify(first.semantic));
    expect(first.run.run_input_digest).toBe(second.run.run_input_digest);
  });

  it("does not collapse two identical requests", () => {
    const result = run([
      "# SYNTHETIC multiplicity",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03 subTransferId: A"),
      line(3, 12, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03 subTransferId: A"),
    ]);
    const counts = result.semantic.active.find((item) => item.node === "H-INSTALL")?.leaf_counts.Uds2103Request;
    expect(counts).toBe(2);
  });

  it("drops TRUE when the only request leaf disappears and rises when it is added", () => {
    const base = [
      "# SYNTHETIC perturb",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x16e2"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
    ];
    const request = line(4, 13, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03 subTransferId: A");
    const missing = run(base);
    const present = run([...base, request]);
    expect(started(missing).every((item) => item.verdict !== "TRUE")).toBe(true);
    expect(started(present).some((item) => item.verdict === "TRUE")).toBe(true);
    const slotMissing = missing.semantic.universe_slots.find((item) => item.node === "H-INSTALL");
    const slotPresent = present.semantic.universe_slots.find((item) => item.node === "H-INSTALL");
    expect(slotMissing?.id).toBe(slotPresent?.id);
  });

  it("keeps the candidate projection when only an unclassified line is appended", () => {
    const lines = [
      "# SYNTHETIC irrelevant",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03 subTransferId: A"),
    ];
    const before = run(lines);
    const after = run([...lines, line(3, 14, "heartbeat only")]);
    expect(JSON.stringify(before.semantic)).toBe(JSON.stringify(after.semantic));
    expect(after.run.quality.unclassified_count).toBe(before.run.quality.unclassified_count + 1);
    expect(after.run.run_input_digest).not.toBe(before.run.run_input_digest);
  });

  it("F-BUDGET distinguishes a lossless envelope from an incomplete stop", () => {
    const lines = [
      "# SYNTHETIC budget",
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x16e2"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
      line(4, 13, "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03 subTransferId: A"),
    ];
    const enveloped = run(lines, undefined, undefined, { maxExpansions: 1, allowLosslessEnvelope: true });
    expect(enveloped.status).toBe("ok");
    expect(enveloped.semantic.completeness.expansion_complete).toBe(false);
    expect(enveloped.semantic.completeness.representation_complete).toBe(true);
    expect(enveloped.semantic.unexpanded_slot_ids.length).toBeGreaterThan(0);
    expect(enveloped.semantic.full_check_pass).toBe(false);
    const stopped = GenerateCandidates(
      { files: [{ name: "synthetic.log", bytes: Buffer.from(lines.join("\n")) }] },
      undefined,
      { maxExpansions: 1, allowLosslessEnvelope: false },
    );
    expect(stopped.status).toBe("incomplete");
    expect(stopped.semantic?.completeness.representation_complete).toBe(false);
    expect(stopped.semantic?.full_check_pass).toBe(false);
  });

  it("records missing modules and an open window without deleting the candidate", () => {
    const result = run([
      "# SYNTHETIC coverage",
      line(1, 10, "ProcessSwPackage, subTransferId: A <<Message truncated, too long>>", { apid: "CSM" }),
    ]);
    expect(result.run.quality.missing_module_groups).toEqual(["FAS", "OTDA"]);
    expect(result.run.quality.truncated_records).toBe(1);
    expect(result.run.quality.window_closed).toBe(false);
    expect(result.semantic.active.some((item) => item.node === "H-INSTALL")).toBe(true);
  });

  it("joins a continued DLT payload and rejects binary DLT", () => {
    const text = [
      line(1, 10, '[DEBUG] install : 2 # output.InstallRes = {'),
      '{"code":0,"message":"Success."}',
    ].join("\n");
    const joined = run(text.split("\n"));
    expect(joined.run.quality.continuation_lines).toBe(1);
    expect(joined.semantic.judge.some((item) => item.proposition === "iface_accepted" && item.verdict === "TRUE")).toBe(true);
    const binary = GenerateCandidates({
      files: [{ name: "L1.log", bytes: Buffer.from([0x44, 0x4c, 0x54, 0x01, 0x00]) }],
    });
    expect(binary.status).toBe("err");
    expect(binary.errors.join(" ")).toContain("binary_dlt_not_supported");
    expect(binary.semantic).toBeNull();
  });

  it("does not add a cross-module precedence edge for equal timestamps", () => {
    const same = "1 2026/01/01 00:00:01.000000 10.0000 1 SYN FAS CT 100 log info verbose 1 ProcessSwPackage, subTransferId: A";
    const other = "2 2026/01/01 00:00:01.000000 10.0000 1 SYN OTDA CT 200 log info verbose 1 ProcessSwPackage, subTransferId: B";
    const result = run([same, other, "# SYNTHETIC same-stamp"]);
    expect(result.semantic.cross_module_precedence_edges).toEqual([]);
    expect(bound(result)).toHaveLength(2);
  });

  it("hashes projections without carrying the raw payload", () => {
    const result = run([
      "# SYNTHETIC no-payload",
      line(1, 10, "ProcessSwPackage, subTransferId: A token SYNTHETIC-MARKER"),
    ]);
    const body = JSON.stringify(result);
    expect(body.includes("SYNTHETIC-MARKER")).toBe(false);
    expect(createHash("sha256").update(JSON.stringify(result.semantic)).digest("hex")).toHaveLength(64);
  });
});
