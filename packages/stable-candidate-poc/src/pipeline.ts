import { canonicalJson, digestOf, sha256Hex } from "./canonical.js";
import { inWindow, isBinaryDlt, normNodeAddress, normTarget, parseTextExport } from "./normalize.js";
import { rulepack, rulepackDigest, type Predicate } from "./rulepack.js";
import type {
  Applicability,
  Bundle,
  Completeness,
  ExplicitScope,
  GenerateResult,
  LogicalBudget,
  RootKind,
  RootStatus,
  RunConfig,
  SemanticActive,
  SemanticProjection,
  TargetClass,
  TextRecord,
  Verdict,
} from "./types.js";

interface Hit {
  id: string;
  record: TextRecord;
  predicate: Predicate;
  leaves: string[];
  activityId?: string;
  taskId?: string;
  targets: string[];
  attemptId?: string;
  neqActivity: boolean;
  role: "request" | "response" | "other";
  responseClass: "accept" | "reject" | "unclassified" | "none";
  candidateRequestIds?: string[];
}

interface Evidence {
  key: string;
  occurrence: string;
  predicateId: string;
  leaves: string[];
  target?: string;
  taskId?: string;
  attemptId?: string;
}

interface Attempt {
  id: string;
  occurrence: string;
  via: string;
}

interface Root {
  id: string;
  kind: RootKind;
  status: RootStatus;
  activityId: string | null;
  life: number | null;
  task: string | null;
  taskConflict: boolean;
  targets: string[];
  attempts: Attempt[];
  deviceEpochs: number[];
  processEpochs: string[];
  evidence: Evidence[];
  reasons: string[];
  closed: boolean;
  implicated: string[];
}

interface Slot {
  id: string;
  node: string;
  root: Root;
  task: string | null;
  target: string | null;
  targetClass: TargetClass;
  attempt: string | null;
  obligation: "MUST" | "MAY";
  applicability: Applicability;
  excludeReason?: string;
}

const DEFAULT_BUDGET: LogicalBudget = { maxExpansions: 100_000, allowLosslessEnvelope: true };

export function GenerateCandidates(
  bundle: Bundle,
  explicitScope?: ExplicitScope,
  logicalBudget?: LogicalBudget,
): GenerateResult {
  const budget = logicalBudget ?? DEFAULT_BUDGET;
  const errors: string[] = [];
  if (bundle.files.length === 0) {
    return { status: "err", errors: ["empty_bundle"], semantic: null, run: null };
  }
  for (const file of bundle.files) {
    if (isBinaryDlt(file.bytes)) {
      errors.push(`binary_dlt_not_supported:${file.name}`);
    }
  }
  if (errors.length > 0) return { status: "err", errors, semantic: null, run: null };

  const config = bundle.config ?? {};
  const files = [...bundle.files].sort((a, b) => sha256Hex(a.bytes).localeCompare(sha256Hex(b.bytes)) || a.name.localeCompare(b.name));
  const parsed = files.map((file) => ({ file, parsed: parseTextExport(file), sha256: sha256Hex(file.bytes) }));
  parsed.forEach((item, rank) => {
    for (const record of item.parsed.records) {
      record.sourceRank = rank;
      record.occurrence = `${rank}:${record.ordinal}`;
    }
  });
  const records = parsed.flatMap((item) => item.parsed.records).sort(byProgramOrder);
  const visible = records.filter((record) => inWindow(record.wall, explicitScope?.window));
  const hidden = records.length - visible.length;

  const classified = classify(visible);
  const paired = pairInstall(classified);
  const hits = paired.hits;
  const built = discover(hits, classified.unclassified);
  const admitted = admit(built.roots, explicitScope);
  const nodes = ["H-INSTALL", "H-INSTALL-IFACE"];
  const slots = instantiateSlots(admitted.roots, admitted.unobserved, nodes, config);
  const expanded = expand(slots, budget, built.implicated, config, admitted.roots);

  const qualityBase = {
    record_count: records.length,
    continuation_lines: parsed.reduce((sum, item) => sum + item.parsed.continuationLines, 0),
    unparsed_count: parsed.reduce((sum, item) => sum + item.parsed.unparsed.length, 0),
    unparsed_digest: digestOf(parsed.flatMap((item) => item.parsed.unparsed.map((row) => row.digest)).sort()),
    unclassified_count: built.unclassified.length,
    unclassified_digest: digestOf(built.unclassified.map((record) => record.occurrence).sort()),
    truncated_records: records.filter((record) => record.truncated).length,
    duplicate_dlt_index: parsed.reduce((sum, item) => sum + item.parsed.duplicateDltIndex, 0),
    apids: [...new Set(records.map((record) => record.apid))].sort(),
    missing_module_groups: missingGroups(records),
    terminal_observed: hits.some((hit) => hit.predicate.boundary === "ACTIVITY_END"),
    open_activity_count: admitted.roots.filter((root) => root.kind === "ActivityEpisode" && root.status === "BOUND" && !root.closed).length,
    out_of_scope_count: hidden + admitted.rejected.length,
    out_of_scope_digest: digestOf([...admitted.rejected].sort()),
    unpaired_install_res: built.unpaired,
  };

  const windowClosed =
    qualityBase.terminal_observed &&
    qualityBase.open_activity_count === 0 &&
    admitted.roots.some((root) => root.kind === "ActivityEpisode" && root.status === "BOUND");
  const semantic = sealSemantic(expanded, admitted.roots, built.markers, paired.ambiguous);
  const run = {
    run_input_digest: digestOf({
      files: parsed.map((item) => ({ sha256: item.sha256, bytes: item.file.bytes.length })).sort((a, b) => a.sha256.localeCompare(b.sha256)),
      rulepack: rulepackDigest,
      parser: rulepack.parser,
      config,
      scope: explicitScope ?? null,
      budget,
    }),
    rulepack_id: `${rulepack.id}@${rulepack.version}`,
    rulepack_sha256: rulepackDigest,
    parser: rulepack.parser,
    files: parsed.map((item) => ({ name: item.file.name, sha256: item.sha256, bytes: item.file.bytes.length })),
    quality: {
      ...qualityBase,
      window_closed: windowClosed,
      coverage_complete: windowClosed && qualityBase.missing_module_groups.length === 0 && qualityBase.truncated_records === 0,
    },
  };
  return { status: expanded.status, errors: expanded.errors, semantic, run };
}

function byProgramOrder(a: TextRecord, b: TextRecord): number {
  return a.sourceDigest.localeCompare(b.sourceDigest) || a.ordinal - b.ordinal;
}

function classify(records: TextRecord[]): { hits: Hit[]; unclassified: TextRecord[] } {
  const hits: Hit[] = [];
  const unclassified: TextRecord[] = [];
  for (const record of records) {
    let matched = false;
    for (const predicate of rulepack.predicates) {
      const hit = matchPredicate(record, predicate);
      if (!hit) continue;
      matched = true;
      hits.push(hit);
    }
    if (!matched) unclassified.push(record);
  }
  return { hits, unclassified };
}

function matchPredicate(record: TextRecord, predicate: Predicate): Hit | null {
  if (predicate.type === "regex") {
    const regex = new RegExp(predicate.regex ?? "", "u");
    if (!regex.test(record.payload)) return null;
  } else if (predicate.type === "install_req") {
    if (!/\[DEBUG\] install\s*:\s*\d+\s*#\s*InstallReq\b/u.test(record.payload)) return null;
  } else if (!/\[DEBUG\] install\s*:\s*\d+\s*#\s*output\.InstallRes\b/u.test(record.payload)) {
    return null;
  }
  const responseClass = classifyResponse(record.payload, predicate);
  if (predicate.type === "install_res" && responseClass === "none") return null;
  const activityFromNeq = predicate.poison_activity ? record.payload.match(/HARD_NEQ activity\s+(\S+)/u)?.[1] : undefined;
  const activityId = cleanToken(record.payload.match(/subTransferId:\s*(\S+)/u)?.[1]) ?? activityFromNeq;
  return {
    id: `${record.occurrence}/${predicate.id}`,
    record,
    predicate,
    leaves: [...predicate.leaves],
    activityId,
    taskId: extractTask(record.payload),
    targets: extractTargets(record.payload),
    attemptId: record.payload.match(/correlator:\s*(\S+)/u)?.[1],
    neqActivity: predicate.poison_activity && Boolean(activityId),
    role: predicate.type === "install_req" ? "request" : predicate.type === "install_res" ? "response" : "other",
    responseClass,
  };
}

function classifyResponse(payload: string, predicate: Predicate): Hit["responseClass"] {
  if (predicate.type !== "install_res") return "none";
  const code = payload.match(/"code"\s*:\s*"?([^",}\s]+)"?/u)?.[1];
  const message = payload.match(/"message"\s*:\s*"([^"]*)"/u)?.[1] ?? "";
  if (!code) return "none";
  if (predicate.code && code === predicate.code && message.startsWith(predicate.message_prefix ?? "")) return "accept";
  if (predicate.code_in?.includes(code)) return "reject";
  return "none";
}

function extractTask(payload: string): string | undefined {
  const json = payload.match(/"taskId"\s*:\s*"([^"]+)"/u)?.[1];
  if (json) return json;
  return cleanToken(payload.match(/taskId\s*[:：]\s*(\S+)/u)?.[1]);
}

function extractTargets(payload: string): string[] {
  const found = new Set<string>();
  for (const match of payload.matchAll(/"nodeAddress"\s*:\s*"?([0-9a-fA-Fx]+)"?/gu)) {
    const target = normNodeAddress(match[1]);
    if (target) found.add(target);
  }
  const addressField = payload.includes("ReceiveProxyMessage") ? /\bsa:\s*(0x[0-9a-fA-F]+)/u : /\bta:\s*(0x[0-9a-fA-F]+)/u;
  const target = normTarget(payload.match(addressField)?.[1]);
  if (target) found.add(target);
  return [...found].sort();
}

function cleanToken(value: string | undefined): string | undefined {
  if (!value) return undefined;
  const cleaned = value.replace(/[,;]+$/u, "");
  return cleaned.length > 0 ? cleaned : undefined;
}

function pairInstall(classified: { hits: Hit[]; unclassified: TextRecord[] }): {
  hits: Hit[];
  ambiguous: { response: string; candidates: string[] }[];
} {
  const open = new Map<string, Hit[]>();
  const ordered = [...classified.hits].sort((a, b) => byProgramOrder(a.record, b.record) || a.predicate.id.localeCompare(b.predicate.id));
  const out: Hit[] = [];
  const ambiguous: { response: string; candidates: string[] }[] = [];
  for (const hit of ordered) {
    if (hit.role === "request") {
      const key = pairKey(hit);
      const pending = open.get(key) ?? [];
      pending.push(hit);
      open.set(key, pending);
      out.push(hit);
      continue;
    }
    if (hit.role === "response") {
      const pending = open.get(pairKey(hit)) ?? [];
      const owned = hasOwnInstallCorrelator(hit);
      const pool = owned ? pending.filter((request) => installCorrelatorMatches(hit, request)) : pending;
      if (pool.length === 1) {
        const request = pool[0];
        if (request) {
          bindInstallResponse(hit, request);
          const index = pending.indexOf(request);
          if (index >= 0) pending.splice(index, 1);
        }
      } else if (pool.length > 1) {
        const candidates = pool.map((request) => request.record.occurrence).sort();
        hit.candidateRequestIds = candidates;
        ambiguous.push({ response: hit.record.occurrence, candidates });
      }
      out.push(hit);
      continue;
    }
    out.push(hit);
  }
  return { hits: out.flatMap(splitTargets), ambiguous };
}

function hasOwnInstallCorrelator(hit: Hit): boolean {
  return Boolean(hit.activityId || hit.taskId || hit.targets.length > 0 || hit.attemptId);
}

function installCorrelatorMatches(response: Hit, request: Hit): boolean {
  if (response.activityId && response.activityId !== request.activityId) return false;
  if (response.taskId && response.taskId !== request.taskId) return false;
  if (response.attemptId && request.attemptId && response.attemptId !== request.attemptId) return false;
  if (response.targets.length > 0 && !response.targets.some((target) => request.targets.includes(target))) return false;
  return true;
}

function bindInstallResponse(response: Hit, request: Hit): void {
  response.taskId ??= request.taskId;
  if (response.targets.length === 0) response.targets = [...request.targets];
  response.activityId ??= request.activityId;
  const business = request.attemptId ?? response.attemptId;
  const attempt = business ?? request.record.occurrence;
  if (!request.attemptId) request.attemptId = attempt;
  if (!response.attemptId) response.attemptId = attempt;
}

function pairKey(hit: Hit): string {
  return `${hit.record.sourceDigest}|${hit.record.pid}|${hit.record.apid}`;
}

function splitTargets(hit: Hit): Hit[] {
  if (hit.targets.length <= 1) return [hit];
  return hit.targets.map((target) => ({ ...hit, id: `${hit.id}@${target}`, targets: [target] }));
}

function discover(hits: Hit[], unclassified: TextRecord[]): { roots: Root[]; markers: Root[]; unclassified: TextRecord[]; implicated: string[]; unpaired: number } {
  const poisoned = new Set(hits.filter((hit) => hit.neqActivity && hit.activityId).map((hit) => hit.activityId as string));
  const roots: Root[] = [];
  const markers: Root[] = [];
  const open = new Map<string, Root>();
  const nextLife = new Map<string, number>();
  const envelopes = new Map<string, Root>();
  const conflictRoots = new Map<string, Root>();
  const implicated = new Set<string>();
  const seenEpoch = new Set<string>();
  let unpaired = 0;

  for (const hit of hits) {
    if ((hit.predicate.boundary === "REQUEST_ATOM" || hit.predicate.boundary === "RETRY_BEGIN") && !hit.attemptId) {
      hit.attemptId = `att:${hit.record.occurrence}|${hit.targets[0] ?? "-"}`;
    }
    if (hit.predicate.implicates_uncompiled) implicated.add(hit.predicate.implicates_uncompiled);
    rememberEpoch(markers, seenEpoch, hit.record);
    if (hit.role === "response" && !hit.attemptId) unpaired += 1;
    if (hit.predicate.boundary === "CHECK_RESULT") {
      roots.push(checkRoot(hit));
      continue;
    }
    if (hit.activityId && poisoned.has(hit.activityId)) {
      attach(conflictRoot(conflictRoots, hit.activityId), hit);
      continue;
    }
    if (hit.activityId) {
      placeOnActivity(hit, open, nextLife, roots, envelopes);
      continue;
    }
    placeHeadless(hit, envelopes, roots);
  }
  for (const root of open.values()) {
    if (!root.closed) root.reasons.push("no_explicit_terminal");
  }
  return { roots: [...roots, ...conflictRoots.values()], markers, unclassified, implicated: [...implicated].sort(), unpaired };
}

function rememberEpoch(markers: Root[], seen: Set<string>, record: TextRecord): void {
  const deviceKey = `${record.sourceRank}|${record.ecu}|d${record.deviceEpoch}`;
  if (!seen.has(deviceKey)) {
    seen.add(deviceKey);
    markers.push(marker(`${deviceKey}`, "DeviceEpoch", `device_epoch:${record.deviceEpoch}`, [record.deviceEpoch], []));
  }
  const processKey = `${record.sourceRank}|${record.ecu}|${record.processEpoch}`;
  if (!seen.has(processKey)) {
    seen.add(processKey);
    markers.push(marker(processKey, "ProcessEpoch", record.processEpoch, [record.deviceEpoch], [record.processEpoch]));
  }
}

function marker(id: string, kind: RootKind, reason: string, deviceEpochs: number[], processEpochs: string[]): Root {
  return {
    id: `epoch:${id}`,
    kind,
    status: "BOUND",
    activityId: null,
    life: null,
    task: null,
    taskConflict: false,
    targets: [],
    attempts: [],
    deviceEpochs,
    processEpochs,
    evidence: [],
    reasons: [reason],
    closed: true,
    implicated: [],
  };
}

function checkRoot(hit: Hit): Root {
  const root = blankRoot(`check:${hit.record.occurrence}/${hit.predicate.id}`, "CheckInvocation", "BOUND", [
    hit.predicate.spawn_activity ? "spawn_activity" : "spawn_activity_false",
    hit.predicate.id,
  ]);
  attach(root, hit);
  return root;
}

function conflictRoot(map: Map<string, Root>, activityId: string): Root {
  const existing = map.get(activityId);
  if (existing) return existing;
  const root = blankRoot(`conflict:${activityId}`, "ActivityEpisode", "CONFLICT", ["hard_eq_neq_same_class"]);
  root.activityId = activityId;
  map.set(activityId, root);
  return root;
}

function placeOnActivity(
  hit: Hit,
  open: Map<string, Root>,
  nextLife: Map<string, number>,
  roots: Root[],
  envelopes: Map<string, Root>,
): void {
  const activityId = hit.activityId as string;
  if (hit.predicate.boundary === "ACTIVITY_END") {
    const current = open.get(activityId);
    if (!current) {
      placeHeadless(hit, envelopes, roots, "headless_end");
      return;
    }
    attach(current, hit);
    current.closed = true;
    current.reasons.push("explicit_terminal");
    open.delete(activityId);
    nextLife.set(activityId, (current.life ?? 0) + 1);
    return;
  }
  if (hit.predicate.boundary !== "ACTIVITY_BEGIN" && !open.has(activityId)) {
    placeHeadless(hit, envelopes, roots, "headless_before_begin");
    return;
  }
  let current = open.get(activityId);
  if (!current) {
    const life = nextLife.get(activityId) ?? 0;
    current = blankRoot(`ep:${activityId}#${life}`, "ActivityEpisode", "BOUND", ["hard_activity_id"]);
    current.activityId = activityId;
    current.life = life;
    open.set(activityId, current);
    roots.push(current);
  }
  attach(current, hit);
}

function placeHeadless(hit: Hit, envelopes: Map<string, Root>, roots: Root[], reason = "no_activity_correlator"): void {
  if (hit.predicate.boundary === "CHECK_RESULT") return;
  const target = hit.targets[0] ?? "-";
  const task = hit.taskId ?? "-";
  const status: RootStatus = hit.predicate.boundary === "ACTIVITY_END" || hit.predicate.boundary === "ACTIVITY_BEGIN" ? "PARTIAL" : target === "-" && task === "-" ? "UNDECIDED" : "SYMBOLIC";
  const stated = hit.predicate.boundary === "ACTIVITY_BEGIN" ? "begin_missing_correlator" : hit.predicate.boundary === "ACTIVITY_END" ? "headless_end" : reason;
  const key = `${status}|${hit.predicate.boundary}|${task}|${target}`;
  let root = envelopes.get(key);
  if (!root) {
    root = blankRoot(`sym:${key}`, "ActivityEpisode", status, [stated]);
    if (hit.predicate.boundary === "ACTIVITY_END") root.closed = true;
    envelopes.set(key, root);
    roots.push(root);
  }
  attach(root, hit);
}

function blankRoot(id: string, kind: RootKind, status: RootStatus, reasons: string[]): Root {
  return {
    id,
    kind,
    status,
    activityId: null,
    life: null,
    task: null,
    taskConflict: false,
    targets: [],
    attempts: [],
    deviceEpochs: [],
    processEpochs: [],
    evidence: [],
    reasons,
    closed: false,
    implicated: [],
  };
}

function attach(root: Root, hit: Hit): void {
  const targets = hit.targets.length > 0 ? hit.targets : [undefined];
  for (const target of targets) {
    root.evidence.push({
      key: `${hit.record.occurrence}|${hit.predicate.id}|${target ?? "-"}`,
      occurrence: hit.record.occurrence,
      predicateId: hit.predicate.id,
      leaves: hit.leaves,
      target,
      taskId: hit.taskId,
      attemptId: hit.attemptId,
    });
    if (target && !root.targets.includes(target)) root.targets.push(target);
  }
  root.targets.sort();
  const tasks = [...new Set(root.evidence.map((item) => item.taskId).filter((item): item is string => Boolean(item)))];
  root.taskConflict = tasks.length > 1;
  root.task = tasks.length === 1 ? tasks[0] ?? null : null;
  if (!root.deviceEpochs.includes(hit.record.deviceEpoch)) root.deviceEpochs.push(hit.record.deviceEpoch);
  if (!root.processEpochs.includes(hit.record.processEpoch)) root.processEpochs.push(hit.record.processEpoch);
  root.deviceEpochs.sort((a, b) => a - b);
  root.processEpochs.sort();
  if (hit.predicate.implicates_uncompiled && !root.implicated.includes(hit.predicate.implicates_uncompiled)) {
    root.implicated.push(hit.predicate.implicates_uncompiled);
  }
  if (hit.predicate.boundary === "REQUEST_ATOM" || hit.predicate.boundary === "RETRY_BEGIN") {
    const attempt = hit.attemptId ?? `att:${hit.record.occurrence}|${hit.targets[0] ?? "-"}`;
    if (!root.attempts.some((item) => item.id === attempt)) {
      root.attempts.push({ id: attempt, occurrence: hit.record.occurrence, via: hit.predicate.boundary });
    }
  }
}

function admit(roots: Root[], scope: ExplicitScope | undefined): { roots: Root[]; rejected: string[]; unobserved: { task: string | null; target: string | null }[] } {
  const rejected: string[] = [];
  const kept = roots.filter((root) => {
    if (scope?.tasks && root.task && !scope.tasks.includes(root.task)) {
      rejected.push(root.id);
      return false;
    }
    if (scope?.targets && root.targets.length > 0 && root.targets.every((target) => !scope.targets?.includes(target))) {
      rejected.push(root.id);
      return false;
    }
    return true;
  });
  const unobserved: { task: string | null; target: string | null }[] = [];
  const tasks = scope?.tasks ?? [];
  const targets = scope?.targets ?? [];
  if (tasks.length > 0 && targets.length > 0) {
    for (const task of tasks) {
      for (const target of targets) {
        const seen = kept.some((root) => root.task === task && root.targets.includes(target));
        if (!seen) unobserved.push({ task, target });
      }
    }
  } else {
    for (const task of tasks) {
      if (kept.some((root) => root.task === task)) continue;
      unobserved.push({ task, target: null });
    }
    for (const target of targets) {
      if (kept.some((root) => root.targets.includes(target))) continue;
      unobserved.push({ task: null, target });
    }
  }
  return { roots: kept, rejected, unobserved };
}

function instantiateSlots(
  roots: Root[],
  unobserved: { task: string | null; target: string | null }[],
  nodes: string[],
  config: RunConfig,
): Slot[] {
  const slots: Slot[] = [];
  const activities = roots.filter((root) => root.kind === "ActivityEpisode");
  for (const root of activities) {
    const targets = root.targets.length > 0 ? root.targets : [null];
    for (const target of targets) {
      pushNodeSlots(slots, root, target, nodes, config, false);
    }
  }
  for (const cell of unobserved) {
    const root = blankRoot(`sym:unobserved|${cell.task}|${cell.target ?? "-"}`, "ActivityEpisode", "SYMBOLIC", ["authorized_unobserved"]);
    root.task = cell.task;
    if (cell.target) root.targets = [cell.target];
    roots.push(root);
    pushNodeSlots(slots, root, cell.target, ["H-INSTALL"], config, true);
  }
  return slots.sort((a, b) => a.id.localeCompare(b.id));
}

function pushNodeSlots(slots: Slot[], root: Root, target: string | null, nodes: string[], config: RunConfig, unobserved: boolean): void {
  for (const nodeId of nodes) {
    if (nodeId === "H-INSTALL-IFACE") {
      const attempts = root.attempts.length > 0 ? root.attempts : [{ id: "-", occurrence: "", via: "none" }];
      if (root.attempts.length === 0 && unobserved) continue;
      for (const attempt of attempts) {
        if (attempt.id === "-" && root.attempts.length === 0 && nodeId === "H-INSTALL-IFACE" && root.evidence.length === 0) continue;
        slots.push(makeSlot(root, nodeId, target, attempt.id === "-" ? null : attempt.id, config, unobserved));
      }
      continue;
    }
    slots.push(makeSlot(root, nodeId, target, null, config, unobserved));
  }
  if (config.ipdsBatteryEarlyStop && !config.disableAllCompiled) {
    slots.push(makeSlot(root, "H-INSTALL-FAIL-RETURN", target, null, config, unobserved));
  }
}

function makeSlot(root: Root, nodeId: string, target: string | null, attempt: string | null, config: RunConfig, unobserved: boolean): Slot {
  const node = rulepack.nodes.find((item) => item.id === nodeId);
  const targetClass = classOf(target);
  const id = assertionId(nodeId, root, target, attempt);
  let applicability: Applicability = unobserved ? "unknown" : "applicable";
  let excludeReason: string | undefined;
  if (config.disableAllCompiled) {
    applicability = "not_applicable";
    excludeReason = "config_disabled";
  } else if (config.ipdsBatteryEarlyStop && nodeId === "H-INSTALL") {
    applicability = "not_applicable";
    excludeReason = "early_stop:ipds_battery";
  }
  return {
    id,
    node: nodeId,
    root,
    task: root.task,
    target,
    targetClass,
    attempt,
    obligation: node?.obligation ?? "MUST",
    applicability,
    excludeReason,
  };
}

function classOf(target: string | null): TargetClass {
  if (!target) return "TARGET_UNKNOWN";
  return rulepack.ccu_addresses.includes(target) ? "CCU" : "NON_CCU";
}

function assertionId(node: string, root: Root, target: string | null, attempt: string | null): string {
  const episode = root.activityId ? `activity:${root.activityId}#${root.life ?? 0}` : root.id;
  const dep = digestOf(rulepack.nodes.find((item) => item.id === node) ?? node);
  return sha256Hex(canonicalJson({ node, task: root.task, target, episode, attempt, dep })).slice(0, 32);
}

interface Expansion {
  status: "ok" | "incomplete";
  errors: string[];
  active: SemanticActive[];
  excluded: { slot_id: string; node: string; reason: string }[];
  judge: SemanticProjection["judge"];
  detections: string[];
  gates: string[];
  conflicts: string[];
  unexpanded: string[];
  implicated: string[];
  completeness: Completeness;
  slots: Slot[];
}

function expand(slots: Slot[], budget: LogicalBudget, implicated: string[], config: RunConfig, roots: Root[]): Expansion {
  const active: SemanticActive[] = [];
  const excluded: Expansion["excluded"] = [];
  const judge: Expansion["judge"] = [];
  const detections = new Set<string>();
  const gates = new Set<string>();
  const conflicts = new Set<string>();
  const unexpanded: string[] = [];
  let used = 0;
  let stopped = false;
  for (const slot of slots) {
    if (slot.applicability === "not_applicable") {
      excluded.push({ slot_id: slot.id, node: slot.node, reason: slot.excludeReason ?? "not_applicable" });
      continue;
    }
    if (stopped) {
      unexpanded.push(slot.id);
      continue;
    }
    if (used >= budget.maxExpansions) {
      stopped = true;
      unexpanded.push(slot.id);
      continue;
    }
    used += 1;
    const evaluated = evaluateSlot(slot, detections, gates, conflicts);
    active.push(evaluated.active);
    judge.push(evaluated.judge);
  }
  const slotIds = new Set(slots.map((slot) => slot.id));
  const accounted = new Set([...active.map((item) => item.slot_id), ...excluded.map((item) => item.slot_id), ...unexpanded]);
  const accounting = [...slotIds].every((id) => accounted.has(id)) && accounted.size === slotIds.size;
  const lossless = unexpanded.every((id) => slotIds.has(id));
  const reasons: string[] = [];
  if (!accounting) reasons.push("accounting_gap");
  if (implicated.length > 0) reasons.push("uncompiled_implicated");
  if (roots.some((root) => root.targets.some((target) => classOf(target) === "CCU") || root.status === "CONFLICT")) reasons.push("rule_gap_or_conflict");
  if (slots.some((slot) => slot.targetClass === "CCU" || slot.targetClass === "TARGET_UNKNOWN")) reasons.push("target_gap_or_unknown");
  if (config.ipdsBatteryEarlyStop) reasons.push("early_stop_config");
  const ruleCoverage = implicated.length === 0 && !reasons.includes("rule_gap_or_conflict") && !reasons.includes("target_gap_or_unknown");
  if (stopped && !budget.allowLosslessEnvelope) {
    return {
      status: "incomplete",
      errors: ["budget_exhausted_no_lossless_envelope"],
      active,
      excluded,
      judge,
      detections: [...detections].sort(),
      gates: [...gates].sort(),
      conflicts: [...conflicts].sort(),
      unexpanded,
      implicated,
      slots,
      completeness: {
        representation_complete: false,
        expansion_complete: false,
        rule_coverage_complete: false,
        accounting_complete: false,
        incomplete_reasons: ["budget_exhausted_no_lossless_envelope", ...reasons],
      },
    };
  }
  if (stopped && (!lossless || !accounting)) {
    return {
      status: "incomplete",
      errors: ["budget_envelope_not_lossless"],
      active,
      excluded,
      judge,
      detections: [...detections].sort(),
      gates: [...gates].sort(),
      conflicts: [...conflicts].sort(),
      unexpanded,
      implicated,
      slots,
      completeness: {
        representation_complete: false,
        expansion_complete: false,
        rule_coverage_complete: false,
        accounting_complete: accounting,
        incomplete_reasons: ["budget_envelope_not_lossless", ...reasons],
      },
    };
  }
  return {
    status: "ok",
    errors: [],
    active,
    excluded,
    judge,
    detections: [...detections].sort(),
    gates: [...gates].sort(),
    conflicts: [...conflicts].sort(),
    unexpanded,
    implicated,
    slots,
    completeness: {
      representation_complete: accounting && lossless,
      expansion_complete: unexpanded.length === 0,
      rule_coverage_complete: ruleCoverage,
      accounting_complete: accounting,
      incomplete_reasons: reasons.filter((reason) => reason !== "early_stop_config"),
    },
  };
}

function evaluateSlot(
  slot: Slot,
  detections: Set<string>,
  gates: Set<string>,
  conflicts: Set<string>,
): { active: SemanticActive; judge: Expansion["judge"][number] } {
  const counts = leafCounts(slot);
  const node = rulepack.nodes.find((item) => item.id === slot.node);
  const proposition = node?.proposition ?? "fail_return";
  if (slot.root.status === "CONFLICT") conflicts.add(slot.root.id);
  let branch: SemanticActive["branch"] = "none";
  let binding: SemanticActive["binding"] = "UNBOUND";
  let verdict: Verdict = "UNKNOWN";
  let reason = "missing_leaf";
  const accept = counts.Accept ?? 0;
  const request = counts.RealFlashRequest ?? 0;
  const session = counts.EcuProgSession ?? 0;
  const initiated = counts.InitiatedInFa ?? 0;
  const udsRequest = counts.Uds2103Request ?? 0;
  const udsResponse = counts.Uds2103Response ?? 0;
  const closed = flashClosure(slot);
  if (slot.node === "H-INSTALL") {
    const alpha = closed.alpha;
    const beta = closed.beta;
    if (slot.targetClass === "CCU") {
      gates.add("RULE_GAP:CCU-H-INSTALL-UDS");
      detections.add(`RULE_GAP:CCU-H-INSTALL-UDS:${slot.id}`);
    }
    if (accept > 0 && request === 0 && session === 0) {
      gates.add("R-GAP-02");
      detections.add(`D-SILENCE:ACCEPT:${slot.root.id}:${slot.target ?? "-"}`);
    }
    if (initiated > 0 && udsRequest === 0 && udsResponse === 0) {
      detections.add(`D-SILENCE:INITIATED:${slot.root.id}:${slot.target ?? "-"}`);
    }
    if (alpha) branch = "alpha";
    else if (beta) branch = "beta";
    const positive = alpha || beta;
    const observed = accept + initiated + request + session + udsRequest + udsResponse + (counts.SessionControlRequest ?? 0) > 0;
    binding = slot.root.status === "CONFLICT" ? "CONFLICT" : positive && slot.root.status === "BOUND" ? "SUPPORTED" : observed ? "PARTIAL" : "UNBOUND";
    if (slot.root.status === "CONFLICT") {
      verdict = "UNKNOWN";
      reason = "conflict_retained";
    } else if (slot.root.status !== "BOUND") {
      verdict = "UNKNOWN";
      reason = positive ? "episode_not_hard_bound" : "episode_not_hard_bound";
    } else if (positive) {
      verdict = "TRUE";
      reason = branch === "alpha" ? "alpha_closed" : "beta_closed";
    } else {
      verdict = "UNKNOWN";
      reason = "parent_not_false";
    }
  } else if (slot.node === "H-INSTALL-IFACE") {
    const attemptEvidence = slot.root.evidence.filter((item) => (slot.attempt ? item.attemptId === slot.attempt || item.occurrence === slot.attempt : true));
    const attemptAccept = attemptEvidence.some((item) => item.leaves.includes("Accept") && (!slot.target || item.target === slot.target));
    const attemptReject = attemptEvidence.some((item) => item.leaves.includes("InstallInterfaceReject") && (!slot.target || item.target === slot.target));
    if (attemptAccept && attemptReject) {
      binding = "CONFLICT";
      verdict = "UNKNOWN";
      reason = "accept_reject_conflict";
      conflicts.add(`${slot.root.id}:${slot.attempt}`);
    } else if (attemptReject) {
      binding = "SUPPORTED";
      verdict = "FALSE";
      reason = "exclusive_reject";
    } else if (attemptAccept) {
      binding = "SUPPORTED";
      verdict = "TRUE";
      reason = "accept_observed";
    } else {
      binding = "UNBOUND";
      verdict = "UNKNOWN";
      reason = "iface_unknown";
    }
  } else {
    binding = "UNBOUND";
    verdict = "UNKNOWN";
    reason = "successor_kept";
  }
  return {
    active: { slot_id: slot.id, node: slot.node, applicability: slot.applicability, binding, branch, leaf_counts: counts },
    judge: { slot_id: slot.id, node: slot.node, proposition, verdict, reason },
  };
}

function flashClosure(slot: Slot): { alpha: boolean; beta: boolean } {
  const evidence = evidenceForSlot(slot);
  const accepts = evidence.filter((item) => item.leaves.includes("Accept"));
  const requests = evidence.filter((item) => item.leaves.includes("RealFlashRequest"));
  const sessions = evidence.filter((item) => item.leaves.includes("EcuProgSession"));
  const initiated = evidence.filter((item) => item.leaves.includes("InitiatedInFa"));
  const uds = evidence.filter((item) => item.leaves.includes("Uds2103Request") || item.leaves.includes("Uds2103Response"));
  const distinctAttempts = distinctAttemptIds(slot, evidence);
  const alpha = accepts.some((left) => [...requests, ...sessions].some((right) => attemptsCompatible(left.attemptId, right.attemptId, distinctAttempts)));
  const beta =
    slot.targetClass === "NON_CCU" &&
    initiated.some((left) => uds.some((right) => episodeOrAttempt(left.attemptId, right.attemptId, distinctAttempts)));
  return { alpha, beta };
}

function distinctAttemptIds(slot: Slot, evidence: Evidence[]): number {
  const ids = new Set<string>(slot.root.attempts.map((item) => item.id));
  for (const item of evidence) if (item.attemptId) ids.add(item.attemptId);
  return ids.size;
}

function attemptsCompatible(left: string | undefined, right: string | undefined, distinctAttempts: number): boolean {
  if (left && right) return left === right;
  return distinctAttempts <= 1;
}

function episodeOrAttempt(initiated: string | undefined, uds: string | undefined, distinctAttempts: number): boolean {
  if (initiated && uds) return initiated === uds;
  if (!uds) return distinctAttempts <= 1;
  return true;
}

function evidenceForSlot(slot: Slot): Evidence[] {
  return slot.root.evidence.filter((evidence) => {
    if (slot.target && evidence.target && evidence.target !== slot.target) return false;
    if (slot.target && !evidence.target && slot.root.targets.length !== 1) return false;
    if (!slot.target && evidence.target) return false;
    return true;
  });
}

function leafCounts(slot: Slot): Record<string, number> {
  const counts = new Map<string, Set<string>>();
  for (const evidence of evidenceForSlot(slot)) {
    for (const leaf of evidence.leaves) {
      const set = counts.get(leaf) ?? new Set<string>();
      set.add(evidence.occurrence);
      counts.set(leaf, set);
    }
  }
  return Object.fromEntries([...counts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([leaf, set]) => [leaf, set.size]));
}

function missingGroups(records: TextRecord[]): string[] {
  const apids = new Set(records.map((record) => record.apid));
  return rulepack.required_apid_groups.filter((group) => group.every((apid) => !apids.has(apid))).map((group) => group.join("|")).sort();
}

function sealSemantic(
  expanded: Expansion,
  roots: Root[],
  markers: Root[],
  ambiguous: { response: string; candidates: string[] }[],
): SemanticProjection {
  const allRoots = [...roots, ...markers].sort((a, b) => a.id.localeCompare(b.id));
  const rootView = allRoots.map(viewRoot);
  const slots = expanded.slots.map((slot) => ({
    id: slot.id,
    node: slot.node,
    root_id: slot.root.id,
    task: slot.task,
    target: slot.target,
    target_class: slot.targetClass,
    attempt: slot.attempt,
    obligation: slot.obligation,
  }));
  const completeness = expanded.completeness;
  return {
    roots: rootView,
    universe_slots: slots,
    universe_root_ids: rootView.map((root) => root.id),
    active: expanded.active,
    excluded: expanded.excluded,
    unanchored: [],
    unexpanded_slot_ids: expanded.unexpanded,
    judge: expanded.judge,
    detections: expanded.detections,
    gates: expanded.gates,
    conflicts: expanded.conflicts,
    completeness,
    catalog_not_compiled: [...rulepack.catalog_not_compiled],
    full_catalog_covered: false,
    full_check_pass: false,
    cross_module_precedence_edges: [],
    weak_domains: weakDomains(roots),
    install_pairing_ambiguous: [...ambiguous].sort((a, b) => a.response.localeCompare(b.response)),
  };
}

function weakDomains(roots: Root[]): { key: string; root_ids: string[] }[] {
  const grouped = new Map<string, string[]>();
  for (const root of roots) {
    if (root.kind !== "ActivityEpisode") continue;
    for (const target of root.targets) appendDomain(grouped, `target:${target}`, root.id);
    if (root.task) appendDomain(grouped, `task:${root.task}`, root.id);
  }
  return [...grouped.entries()]
    .map(([key, ids]) => ({ key, root_ids: [...new Set(ids)].sort() }))
    .filter((item) => item.root_ids.length > 1)
    .sort((a, b) => a.key.localeCompare(b.key));
}

function appendDomain(grouped: Map<string, string[]>, key: string, id: string): void {
  const list = grouped.get(key);
  if (list) list.push(id);
  else grouped.set(key, [id]);
}

function viewRoot(root: Root): SemanticProjection["roots"][number] {
  return {
    id: root.id,
    kind: root.kind,
    status: root.status,
    activity_id: root.activityId,
    life: root.life,
    task: root.taskConflict ? null : root.task,
    targets: [...root.targets],
    attempts: root.attempts.map((item) => item.id).sort(),
    device_epochs: [...root.deviceEpochs],
    process_epochs: [...root.processEpochs],
    evidence: root.evidence.map((item) => item.key).sort(),
    reasons: [...root.reasons].sort(),
    closed: root.closed,
  };
}
