import { digestOf } from "./canonical.js";

export interface Predicate {
  id: string;
  type: "regex" | "install_req" | "install_res";
  leaves: string[];
  boundary:
    | "CHECK_RESULT"
    | "ACTIVITY_BEGIN"
    | "ACTIVITY_STEP"
    | "ACTIVITY_END"
    | "ACTIVITY_RESUME"
    | "REQUEST_ATOM"
    | "RETRY_BEGIN";
  regex?: string;
  code?: string;
  code_in?: string[];
  message_prefix?: string;
  implicates_uncompiled?: string;
  spawn_activity: boolean;
  poison_activity: boolean;
  note: string;
  source: string;
}

export interface Rulepack {
  id: string;
  version: string;
  parser: string;
  spec_sha256: string;
  design_sha256: string;
  compiled_nodes: string[];
  catalog_not_compiled: string[];
  required_apid_groups: string[][];
  ccu_addresses: string[];
  predicates: Predicate[];
  nodes: {
    id: string;
    obligation: "MUST" | "MAY";
    proposition: "flash_started" | "iface_accepted" | "fail_return";
  }[];
}

const SPEC = "2860242f86260d2739dda841d9148c7764827bafd42cd058229d9560051494fc";

export const rulepack: Rulepack = {
  id: "h-install-poc",
  version: "0.3.0",
  parser: "dlt-text-export-v1",
  spec_sha256: SPEC,
  design_sha256: "37888fa7e84dac961817ec691e26f21e23fa7fec9d733b23287d08234d01770e",
  compiled_nodes: ["H-INSTALL", "H-INSTALL-IFACE"],
  catalog_not_compiled: [
    "H-CLOUD",
    "H-CFG-FA",
    "H-INV",
    "H-MANIFEST",
    "H-PRECOND",
    "H-MUTE",
    "H-SESS",
    "H-PROG",
    "H-END",
    "H-BUS-ALIVE",
    "H-VEH",
    "H-SWITCH",
    "H-CANCEL",
    "H-WAIT60",
    "H-SWXFER",
    "H-APPROVAL",
    "H-REG",
    "H-CHECK",
    "H-PRECOND-CSM",
    "H-FLASH-OK",
    "H-METHOD-RET",
    "H-ROLLBACK",
    "H-ACT",
    "H-FINISH",
  ],
  required_apid_groups: [["FAS"], ["OTDA"]],
  ccu_addresses: ["0x004f"],
  nodes: [
    { id: "H-INSTALL", obligation: "MUST", proposition: "flash_started" },
    { id: "H-INSTALL-IFACE", obligation: "MUST", proposition: "iface_accepted" },
    { id: "H-INSTALL-FAIL-RETURN", obligation: "MAY", proposition: "fail_return" },
  ],
  predicates: [
    {
      id: "P-INSTALL-REQ",
      type: "install_req",
      leaves: [],
      boundary: "REQUEST_ATOM",
      spawn_activity: false,
      poison_activity: false,
      note: "FA 接口 InstallReq 只提供调用配对与 nodeAddress/taskId，本身不是 Accept。retryTimes 是计划字段，不另计 attempt。",
      source: `SPEC §2.3 H-INSTALL / G5 调用配对。spec ${SPEC}`,
    },
    {
      id: "P-INSTALL-ACCEPT",
      type: "install_res",
      leaves: ["Accept"],
      boundary: "REQUEST_ATOM",
      code: "0",
      message_prefix: "Success",
      spawn_activity: false,
      poison_activity: false,
      note: "把 SPEC 的 install Accept 绑到文本导出 output.InstallRes code 0 且 message 前缀 Success。这是 PoC 表面映射，不是新的 SoT 句。",
      source: `SPEC §2.3 L159 install Accept。spec ${SPEC}`,
    },
    {
      id: "P-INSTALL-REJECT",
      type: "install_res",
      leaves: ["InstallInterfaceReject"],
      boundary: "REQUEST_ATOM",
      code_in: ["POC_REJECT"],
      spawn_activity: false,
      poison_activity: false,
      note: "仅示意互斥码 POC_REJECT，供子命题「该次调用接口已接受」FALSE。不是现场日志原句，也不能否定父命题已开始。",
      source: "CROSS-REVIEW M2 示意子命题。非现行父命题硬否定句。",
    },
    {
      id: "P-2103-REQ",
      type: "regex",
      regex: "\\|\\s*SendData\\s+sa:\\s*0x[0-9A-Fa-f]+\\s+ta:\\s*0x[0-9A-Fa-f]+\\s+size:\\s*\\d+\\s+payload:\\s+(?:31 01 2103|31 01 21 03)\\b",
      leaves: ["Uds2103Request", "RealFlashRequest"],
      boundary: "ACTIVITY_STEP",
      spawn_activity: false,
      poison_activity: false,
      note: "只认 | SendData sa: ta: size: payload: 这个导出调用头上的实际发送。叙述里出现 SendData 和字节不算。同一条发送同时是 Uds2103Request。",
      source: `SPEC §2.3 刷写相关 Request；§7.2.2 L390 实际发送。spec ${SPEC}`,
    },
    {
      id: "P-2103-RSP",
      type: "regex",
      regex: "\\|\\s*ReceiveProxyMessage\\s+sa:\\s*0x[0-9A-Fa-f]+\\s+ta:\\s*0x[0-9A-Fa-f]+\\s+size:\\s*\\d+\\s+payload:\\s+71 01 21 03\\b",
      leaves: ["Uds2103Response"],
      boundary: "ACTIVITY_STEP",
      spawn_activity: false,
      poison_activity: false,
      note: "肯定应答只服务 β 的「应答」侧，不改名为 RealFlashRequest。方向必须是 ReceiveProxyMessage，目标取 sa 而不是 ta。SendData 上的 71 不算。7F 31 不满足本叶，也不把已闭合的 α 打回 UNKNOWN，更不是父 FALSE。",
      source: `SPEC §7.2.2 L390 实际应答只写在 β 等价支。spec ${SPEC}`,
    },
    {
      id: "P-SESS-REQ",
      type: "regex",
      regex: "\\|\\s*SendData\\s+sa:\\s*0x[0-9A-Fa-f]+\\s+ta:\\s*0x[0-9A-Fa-f]+\\s+size:\\s*\\d+\\s+payload:\\s+10 02\\b",
      leaves: ["SessionControlRequest"],
      boundary: "ACTIVITY_STEP",
      spawn_activity: false,
      poison_activity: false,
      note: "只认 | SendData sa: ta: size: payload: 10 02。这是 H-SESS 发送，不是已进入会话，也不是 31 01 2103。",
      source: `SPEC §2.3 L158 H-SESS「0x10 实际发送」。spec ${SPEC}`,
    },
    {
      id: "P-SESS-ENTERED",
      type: "regex",
      regex: "\\|\\s*ReceiveProxyMessage\\s+sa:\\s*0x[0-9A-Fa-f]+\\s+ta:\\s*0x[0-9A-Fa-f]+\\s+size:\\s*\\d+\\s+payload:\\s+50 02\\b",
      leaves: ["EcuProgSession"],
      boundary: "ACTIVITY_STEP",
      spawn_activity: false,
      poison_activity: false,
      note: "50 02 是 10 02 的肯定应答，且只在 ReceiveProxyMessage 上记「已进入刷写会话」，目标取 sa。不升成 RealFlashRequest。同 episode/target/相容 attempt 才能和 Accept 合成 α。",
      source: `SPEC §2.3 L158 会话要有返回；L159「进入刷写会话证据」。spec ${SPEC}`,
    },
    {
      id: "P-INITIATED",
      type: "regex",
      regex: "ProcessSwPackage initiated in fa",
      leaves: ["InitiatedInFa"],
      boundary: "ACTIVITY_STEP",
      spawn_activity: false,
      poison_activity: false,
      note: "必须整句匹配。Cancel initiated in fa / AttemptStateRecovery initiated in fa 不是本叶。",
      source: `SPEC §7.2.1 L374 与 §7.2.2 L390。spec ${SPEC}`,
    },
    {
      id: "P-SWPKG-BEGIN",
      type: "regex",
      regex: "ProcessSwPackage, subTransferId:",
      leaves: [],
      boundary: "ACTIVITY_BEGIN",
      spawn_activity: false,
      poison_activity: false,
      note: "FA 软件包处理开始锚。subTransferId 是硬活动关联，不是 task 字符串。",
      source: `SPEC §7.2.1 跳 6。spec ${SPEC}`,
    },
    {
      id: "P-IDLE-END",
      type: "regex",
      regex: "TURN TO IDLE STATE",
      leaves: [],
      boundary: "ACTIVITY_END",
      spawn_activity: false,
      poison_activity: false,
      note: "显式终态句。无同一 subTransferId 的开放 episode 时只登记部分终态，不新开 BEGIN，也不关闭全部开放活动。",
      source: `SPEC §7.2.1 跳 7 kIdle；日志原句大小写保留。spec ${SPEC}`,
    },
    {
      id: "P-CHECK-NONEW",
      type: "regex",
      regex: "\\*{6} 暂无新版本 ！！！\\*{5}:?",
      leaves: [],
      boundary: "CHECK_RESULT",
      implicates_uncompiled: "H-CHECK",
      spawn_activity: false,
      poison_activity: false,
      note: "同 task 暂无新版本。不新建下载/触发/刷写链，也不把既有活动标 not_applicable。暂无新版本的内容 不是本句。",
      source: `SPEC §7.2.1 L371；feature-map 03 / pm-brief。spec ${SPEC}`,
    },
    {
      id: "P-CHECK-NEW",
      type: "regex",
      regex: "\\*{6} 检查到新版本升级 ！！！\\*{5}:?",
      leaves: [],
      boundary: "CHECK_RESULT",
      implicates_uncompiled: "H-CHECK",
      spawn_activity: false,
      poison_activity: false,
      note: "检查到新版本只产生 CheckInvocation。不因该行创建 ActivityEpisode。",
      source: `SPEC §7.2.1 L371。spec ${SPEC}`,
    },
    {
      id: "P-RETRY-BEGIN",
      type: "regex",
      regex: "RETRY_BEGIN correlator:\\s*(\\S+)",
      leaves: [],
      boundary: "RETRY_BEGIN",
      spawn_activity: false,
      poison_activity: false,
      note: "示意：唯一 attempt 关联符才算已发生的重试。单独的 retry plan / retryTimes 没有对应谓词。",
      source: "ALGORITHM-DESIGN §2.1 RETRY_BEGIN。示意关联，不是现场原句。",
    },
    {
      id: "P-HARD-NEQ",
      type: "regex",
      regex: "HARD_NEQ activity\\s+(\\S+)",
      leaves: [],
      boundary: "ACTIVITY_STEP",
      spawn_activity: false,
      poison_activity: true,
      note: "示意硬互斥。与同一 activity 键的硬相等同时成立时，整类留 CONFLICT，不删边。",
      source: "ALGORITHM-DESIGN §3 硬互斥。示意夹具句。",
    },
  ],
};

export const rulepackDigest = digestOf(rulepack);

export function predicateById(id: string): Predicate {
  const found = rulepack.predicates.find((item) => item.id === id);
  if (!found) throw new Error(`missing predicate ${id}`);
  return found;
}
