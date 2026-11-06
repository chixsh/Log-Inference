import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { GenerateCandidates } from "../src/index.js";

const RAW = process.env.POC_RAW_ZIP;

const expected = {
  a19g: { bytes: 2714151, sha256: "bc1e59dc7612f400304dd2128bdaf0e72150398e87d64511d96dc3d8298725db" },
  pv093: { bytes: 29138595, sha256: "1433ca424638f3f73ed37db4acb470a0b73fa8c7c6a800ef7c2b0cabe6346368" },
  blind1: {
    "L1-CSM.log": "47a60a07f31d0f9df9442bd44c687ecab34794451e0e064a12113f654830706d",
    "L2-FAS.log": "93e5ddf92966b60a77e43a4674109f7450c321a67765ed5a38d1affc139b75fb",
    "L3-OTDA-OTAM.log": "38ade340dfa7d0928b9f59441e1aa5172a630a61ea5231856bae0407b39ab873",
    "L4-UCMM.log": "96c7dfd266a971f2a23c91e9bac674adf12343e6405e8d490476dbfb462275fc",
  },
};

function sha(bytes: Buffer): string {
  return createHash("sha256").update(bytes).digest("hex");
}

describe("real text exports", () => {
  it.skipIf(!RAW)("replays pv093 and a19g from the verified zip and leaves blind1 unparsed", () => {
    const dir = mkdtempSync(path.join(tmpdir(), "poc-replay-"));
    try {
      execFileSync("unzip", ["-q", RAW ?? "", "-d", dir], { stdio: "ignore" });
      const a19 = readFileSync(path.join(dir, "raw-logs/a19g-dlt-text/logtext.txt"));
      expect(a19.length).toBe(expected.a19g.bytes);
      expect(sha(a19)).toBe(expected.a19g.sha256);
      const inner = path.join(dir, "raw-logs/pv093-dlt-text/01M6JRFH0H8FRSPBVH4A6FKXTZ-logtext.zip");
      const pvDir = path.join(dir, "pv");
      execFileSync("unzip", ["-q", inner, "-d", pvDir], { stdio: "ignore" });
      const pv = readFileSync(path.join(pvDir, "logtext.txt"));
      expect(pv.length).toBe(expected.pv093.bytes);
      expect(sha(pv)).toBe(expected.pv093.sha256);
      for (const [name, digest] of Object.entries(expected.blind1)) {
        const bytes = readFileSync(path.join(dir, "raw-logs/blind1-dlt", name));
        expect(sha(bytes)).toBe(digest);
        const refused = GenerateCandidates({ files: [{ name, bytes }] });
        expect(refused.status).toBe("err");
        expect(refused.semantic).toBeNull();
      }
      const pvRun = GenerateCandidates({ files: [{ name: "pv093-logtext.txt", bytes: pv }] });
      const a19Run = GenerateCandidates({ files: [{ name: "a19g-logtext.txt", bytes: a19 }] });
      expect(pvRun.status).toBe("ok");
      expect(a19Run.status).toBe("ok");
      if (pvRun.status !== "ok" || a19Run.status !== "ok") return;
      expect(pvRun.run.files[0]?.sha256).toBe(expected.pv093.sha256);
      expect(a19Run.run.files[0]?.sha256).toBe(expected.a19g.sha256);
      expect(pvRun.run.quality.record_count).toBeGreaterThan(100000);
      expect(a19Run.run.quality.record_count).toBe(16299);
      expect(pvRun.semantic.judge.some((item) => item.proposition === "flash_started" && item.verdict === "FALSE")).toBe(false);
      expect(pvRun.semantic.judge.some((item) => item.proposition === "flash_started" && item.verdict === "TRUE")).toBe(false);
      expect(pvRun.semantic.judge.filter((item) => item.proposition === "iface_accepted" && item.verdict === "TRUE")).toHaveLength(17);
      expect(pvRun.semantic.install_pairing_ambiguous).toEqual([]);
      const mfs = pvRun.semantic.roots.find((root) => root.targets.includes("0x0765") && root.evidence.some((item) => item.includes("P-INSTALL-ACCEPT")));
      expect(mfs?.evidence).toEqual(["0:116419|P-INSTALL-REQ|0x0765", "0:116421|P-INSTALL-ACCEPT|0x0765"]);
      expect(pvRun.semantic.active.some((item) => item.leaf_counts.RealFlashRequest && !item.leaf_counts.Uds2103Request)).toBe(false);
      expect(a19Run.semantic.judge.some((item) => item.proposition === "flash_started" && item.verdict === "FALSE")).toBe(false);
      expect(a19Run.semantic.roots.filter((root) => root.kind === "CheckInvocation")).toHaveLength(3);
      const idle = a19Run.semantic.roots.find((root) => root.reasons.includes("headless_end"));
      expect(idle?.evidence).toEqual(["0:12684|P-IDLE-END|-", "0:4673|P-IDLE-END|-"]);
      expect(a19Run.semantic.roots.filter((root) => root.kind === "ActivityEpisode" && root.status === "BOUND")).toHaveLength(0);
      expect(pvRun.semantic.full_check_pass).toBe(false);
      expect(a19Run.semantic.full_check_pass).toBe(false);
      expect(pvRun.run.quality.window_closed).toBe(false);
      const forward = GenerateCandidates({
        files: [
          { name: "a19g-logtext.txt", bytes: a19 },
          { name: "pv093-logtext.txt", bytes: pv },
        ],
      });
      const reverse = GenerateCandidates({
        files: [
          { name: "pv093-logtext.txt", bytes: pv },
          { name: "a19g-logtext.txt", bytes: a19 },
        ],
      });
      expect(forward.status).toBe("ok");
      expect(JSON.stringify(forward.semantic)).toBe(JSON.stringify(reverse.semantic));
      const body = JSON.stringify(pvRun) + JSON.stringify(a19Run);
      expect(/OTA_LAB_VIN|PRIVATE KEY/u.test(body)).toBe(false);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
