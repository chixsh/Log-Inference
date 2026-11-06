import { describe, expect, it } from "vitest";
import { GenerateCandidates } from "../src/index.js";
import type { GenerateOk } from "../src/types.js";

function line(index: number, uptime: number, payload: string): string {
  const second = String(index).padStart(2, "0");
  return `${index} 2026/01/01 00:00:${second}.000000 ${uptime.toFixed(4)} 1 SYN FAS CT 100 log info verbose 1 ${payload}`;
}

function run(lines: string[]): GenerateOk {
  const result = GenerateCandidates({ files: [{ name: "synthetic.log", bytes: Buffer.from(["# SYNTHETIC binding-boundary", ...lines].join("\n")) }] });
  expect(result.status).not.toBe("err");
  return result as GenerateOk;
}

function flash(result: GenerateOk) {
  return result.semantic.judge.filter((item) => item.proposition === "flash_started");
}

const send2103 = "| SendData sa: 0x0e02 ta: 0x16e2 size: 4 payload: 31 01 21 03";

describe("proven attempt and typed call", () => {
  it("closes alpha when the request and the 2103 share one business correlator", () => {
    const result = run([
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x16e2"} subTransferId: A correlator:same'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
      line(4, 13, `${send2103} subTransferId: A correlator:same`),
    ]);
    expect(flash(result).some((item) => item.verdict === "TRUE")).toBe(true);
    expect(flash(result).every((item) => item.verdict !== "FALSE")).toBe(true);
  });

  it("does not close alpha from an unscoped 2103 once a second attempt exists", () => {
    const result = run([
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x16e2"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
      line(4, 13, "RETRY_BEGIN correlator:a2 subTransferId: A"),
      line(5, 14, `${send2103} subTransferId: A`),
    ]);
    expect(flash(result).every((item) => item.verdict !== "TRUE")).toBe(true);
    expect(result.semantic.roots.find((root) => root.activity_id === "A")?.evidence.some((item) => item.includes("P-2103-REQ"))).toBe(true);
  });

  it("still closes alpha when that 2103 is the only call in the episode", () => {
    const result = run([
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x16e2"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
      line(4, 13, `${send2103} subTransferId: A`),
    ]);
    expect(flash(result).some((item) => item.verdict === "TRUE")).toBe(true);
  });

  it("does not treat a prose mention of a receive call as session entry", () => {
    const result = run([
      line(1, 10, "ProcessSwPackage, subTransferId: A"),
      line(2, 11, '[DEBUG] install : 1 # InstallReq = {"nodeAddress":"0x16e2"} subTransferId: A'),
      line(3, 12, '[DEBUG] install : 2 # output.InstallRes = {"code":0,"message":"Success."} subTransferId: A'),
      line(4, 13, "operator note: maybe ReceiveProxyMessage later sa: 0x16e2 payload:  50 02 subTransferId: A"),
    ]);
    expect(flash(result).every((item) => item.verdict !== "TRUE")).toBe(true);
    expect(result.semantic.active.some((item) => item.leaf_counts.EcuProgSession)).toBe(false);
  });
});
