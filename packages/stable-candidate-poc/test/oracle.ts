/**
 * 手写预期。不是 GenerateCandidates 的输出回写。
 * 标签：独立核读预期 / 待客户确认。不是人工金标，也不是旧报告。
 */
export const oracle = {
  trueAlpha: { proposition: "flash_started", verdict: "TRUE", branch: "alpha" },
  trueBeta: { proposition: "flash_started", verdict: "TRUE", branch: "beta" },
  acceptOnly: { proposition: "flash_started", verdict: "UNKNOWN", gate: "R-GAP-02" },
  ifaceFalse: { proposition: "iface_accepted", verdict: "FALSE" },
  parentNotFalse: { proposition: "flash_started", not: "FALSE" },
  ccuNotFalse: { proposition: "flash_started", verdict: "UNKNOWN", gate: "RULE_GAP:CCU-H-INSTALL-UDS" },
  acceptPlusSessionRequest: { proposition: "flash_started", verdict: "UNKNOWN" },
  sessionEntered: { proposition: "flash_started", verdict: "TRUE", branch: "alpha" },
  acceptPlus2103Response: { proposition: "flash_started", verdict: "UNKNOWN" },
  betaFromResponse: { proposition: "flash_started", verdict: "TRUE", branch: "beta" },
  ambiguousInstall: { proposition: "flash_started", verdict: "UNKNOWN" },
  crossAttempt: { proposition: "flash_started", verdict: "UNKNOWN" },
} as const;
