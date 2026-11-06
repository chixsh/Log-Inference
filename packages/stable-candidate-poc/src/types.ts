export type RunStatus = "ok" | "incomplete" | "err";

export type Applicability = "applicable" | "not_applicable" | "unknown";

export type RootStatus = "BOUND" | "PARTIAL" | "SYMBOLIC" | "UNDECIDED" | "CONFLICT";

export type RootKind = "CheckInvocation" | "ActivityEpisode" | "DeviceEpoch" | "ProcessEpoch";

export type TargetClass = "CCU" | "NON_CCU" | "TARGET_UNKNOWN";

export type Verdict = "TRUE" | "FALSE" | "UNKNOWN";

export interface ExplicitScope {
  tasks?: string[];
  targets?: string[];
  window?: { start: string; end: string };
}

export interface RunConfig {
  ipdsBatteryEarlyStop?: boolean;
  disableAllCompiled?: boolean;
}

export interface LogicalBudget {
  maxExpansions: number;
  allowLosslessEnvelope: boolean;
}

export interface BundleFile {
  name: string;
  bytes: Buffer;
}

export interface Bundle {
  files: BundleFile[];
  config?: RunConfig;
}

export interface TextRecord {
  occurrence: string;
  sourceDigest: string;
  sourceRank: number;
  sourceName: string;
  ordinal: number;
  dltIndex: string;
  wall: string;
  uptime: number;
  ecu: string;
  apid: string;
  ctid: string;
  pid: string;
  payload: string;
  continuationLines: number;
  truncated: boolean;
  deviceEpoch: number;
  processEpoch: string;
}

export interface GenerateOk {
  status: "ok" | "incomplete";
  errors: string[];
  semantic: SemanticProjection;
  run: RunSummary;
}

export interface GenerateErr {
  status: "err";
  errors: string[];
  semantic: null;
  run: null;
}

export type GenerateResult = GenerateOk | GenerateErr;

export interface SemanticProjection {
  roots: SemanticRoot[];
  universe_slots: SemanticSlot[];
  universe_root_ids: string[];
  active: SemanticActive[];
  excluded: SemanticExcluded[];
  unanchored: string[];
  unexpanded_slot_ids: string[];
  judge: SemanticJudge[];
  detections: string[];
  gates: string[];
  conflicts: string[];
  completeness: Completeness;
  catalog_not_compiled: string[];
  full_catalog_covered: false;
  full_check_pass: false;
  cross_module_precedence_edges: [];
  weak_domains: { key: string; root_ids: string[] }[];
  install_pairing_ambiguous: { response: string; candidates: string[] }[];
}

export interface SemanticRoot {
  id: string;
  kind: RootKind;
  status: RootStatus;
  activity_id: string | null;
  life: number | null;
  task: string | null;
  targets: string[];
  attempts: string[];
  device_epochs: number[];
  process_epochs: string[];
  evidence: string[];
  reasons: string[];
  closed: boolean;
}

export interface SemanticSlot {
  id: string;
  node: string;
  root_id: string;
  task: string | null;
  target: string | null;
  target_class: TargetClass;
  attempt: string | null;
  obligation: "MUST" | "MAY";
}

export interface SemanticActive {
  slot_id: string;
  node: string;
  applicability: Applicability;
  binding: "SUPPORTED" | "NOT_ESTABLISHED" | "PARTIAL" | "CONFLICT" | "UNBOUND";
  branch: "alpha" | "beta" | "none";
  leaf_counts: Record<string, number>;
}

export interface SemanticExcluded {
  slot_id: string;
  node: string;
  reason: string;
}

export interface SemanticJudge {
  slot_id: string;
  node: string;
  proposition: "flash_started" | "iface_accepted" | "fail_return";
  verdict: Verdict;
  reason: string;
}

export interface Completeness {
  representation_complete: boolean;
  expansion_complete: boolean;
  rule_coverage_complete: boolean;
  accounting_complete: boolean;
  incomplete_reasons: string[];
}

export interface RunSummary {
  run_input_digest: string;
  rulepack_id: string;
  rulepack_sha256: string;
  parser: string;
  files: { name: string; sha256: string; bytes: number }[];
  quality: {
    record_count: number;
    continuation_lines: number;
    unparsed_count: number;
    unparsed_digest: string;
    unclassified_count: number;
    unclassified_digest: string;
    truncated_records: number;
    duplicate_dlt_index: number;
    apids: string[];
    missing_module_groups: string[];
    terminal_observed: boolean;
    window_closed: boolean;
    open_activity_count: number;
    out_of_scope_count: number;
    out_of_scope_digest: string;
    unpaired_install_res: number;
    coverage_complete: boolean;
  };
}
