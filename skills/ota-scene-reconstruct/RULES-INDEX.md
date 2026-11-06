# Rule index — ota-scene-reconstruct

Map only. Normative text is `docs/domain/ota-scene-reconstruct/OTA-SCENE-RECONSTRUCT-SPEC-v1.md` (DRAFT v1.2.5, byte copy of the architect file). On conflict, §7.2 overrides §7.1 which overrides earlier sections. Procedure: `SKILL.md`.

## Procedure and output

| Topic | SPEC |
|-------|------|
| Goals, non-goals, A–E output contract | §0 |
| Deliverable `report.md` (DRAFT v1.2.5 §0.1: v1.2.4 body/appendix with `### 要点时序图`, plus participant identity: lifelines are confirmed project components counted after normalization; context/CTID/APID/pid are not components; diagram labels keep a log's function, interface, or symbol name and case; internal observations are parent `Note over`; a child lane needs code or architecture evidence and a proven parent boundary and is not a peer; coverage diagram under `### 时序（完整）` after A and before B, or the existing skip line when the normalized count is under 2) | §0.1 |
| Topology and prior flows A/B | §1; v1.2 seven-hop prior in §7.2 |
| MSO definition | §2.1 |
| Public fields G1–G5 | §2.2 |
| Per-hop MSO | §2.3; v1.1 hops in §7.1; v1.2 hops in §7.2 |
| Baseline package priority (P0 follows the hop, not a fixed FA-first list) | §2.4 as revised by §7.1 |
| Gap gates | §3; v1.1 gates in §7.1; v1.2 gates in §7.2 |
| Deviations | §4.1; v1.1 deviations in §7.1; v1.2 deviations in §7.2 |
| pv-093 worked example (not a special-case rule) | §4.2 |
| Grades HIGH / MED / LOW / N/A | §5.1 |
| Axes E / X / C / K, final = min | §5.2 |
| Up/down adjustments | §5.3 |
| Ceiling: 模块内 / 跨模块 / 整车 | §5.4 |
| Forbidden moves (percentages, complete-story HIGH, customer-wording upgrade) | §5.5 |
| Steps 1–7 | §6 |
| Steps 0, 1-table, 1b, 1c, 4b | §7.1 |
| Acceptance V1–V4 | §7 |
| Acceptance V5–V7 | §7.1 |
| Acceptance V8–V11 (`report.md` + one coverage diagram or skip line under `### 时序（完整）`, older files may still use `### 时序`; v1.2.2: `Note over` ≤2 actors, main-timeline A coverage stays on that full diagram; at most one shorter key-action diagram) | §7.2, §0.1; `SKILL.md` |
| Acceptance V12 (leading `#` verdict · HIGH/MED/LOW, plain `## 正文`, literal `##` path and A–E headings inside `## 附录`, path diff or skip line; call-tree / fork tree optional) | §7.2.6, §0.1; `SKILL.md` |
| Revision record (v1, v1.1, v1.2, v1.2.1, v1.2.2, v1.2.3, v1.2.4, v1.2.5) | §8 |

## Hops

| ID | SPEC |
|----|------|
| H-CLOUD, H-CFG→FA, H-INV, H-MANIFEST, H-PRECOND, H-MUTE, H-SESS, H-INSTALL, H-PROG, H-END, H-BUS-ALIVE, H-VEH | §2.3 |
| H-SWITCH, H-CANCEL, H-WAIT60, H-SWXFER, H-APPROVAL | §7.1 |
| H-REG, H-CHECK, H-PRECOND-CSM, H-FLASH-OK, H-METHOD-RET, H-ROLLBACK, H-ACT, H-FINISH | §7.2 |

§7.2 also refines earlier hops (wording in §7.2 wins on conflict): H-CFG→FA, H-SWXFER, H-APPROVAL, H-INSTALL, H-PROG, H-CANCEL.

Inequalities that those hops force: busy ≠ unreachable (H-MUTE + R-GAP-03), Accept ≠ flashed (H-INSTALL + R-GAP-02), cancel success ≠ IDLE (H-CANCEL + D-ACCEPT-STALL). v1.2: `ProcessSwpkg return true` ≠ 22F189 passed / ECU flashed (H-METHOD-RET + R-GAP-19); activity state back to 0 ≠ Finish success (H-FINISH + R-GAP-20).

## R-GAP

| ID | SPEC |
|----|------|
| R-GAP-01 … R-GAP-12 | §3 |
| R-GAP-13, R-GAP-14, R-GAP-15, R-GAP-16, R-GAP-17, R-GAP-18 | §7.1 |
| R-GAP-19, R-GAP-20, R-GAP-21, R-GAP-22, R-GAP-23, R-GAP-24, R-GAP-25, R-GAP-26, R-GAP-27 | §7.2 |

R-GAP-18 is blind mode: in-sample norm, task table first, whole-case conclusion max MED.

## D-*

| ID | SPEC |
|----|------|
| D-PAIR, D-SILENCE, D-BUSY, D-PROG0, D-SKIP, D-INV51, D-CLOCK, D-REBOOT, D-PRECOND, D-CLOUD | §4.1 |
| D-ACCEPT-STALL, D-POLL-NOTIMEOUT, D-STALE-CMD, D-LOG-CONTRADICT, D-WAIT-BURST | §7.1 |
| D-APPROVAL-STALL, D-ROLLBACK-MASKED, D-STATE-MIX, D-DM-WAIT, D-FINISH-FAIL | §7.2 |

## Confidence axes

| ID | SPEC |
|----|------|
| E 证据闭合 | §5.2 |
| X 排他性 | §5.2 |
| C 对照轨迹 | §5.2 |
| K 跨模块一致性 (independent sources; R-GAP-16) | §5.2, §7.1 |
