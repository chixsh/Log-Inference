# 前提与反证（改代码前）

HEAD `5a9485c74897581cf2f2539a453a6b3e6b7aa12c`，tree `0aad27edad374c57248bccde5892b8cb562f8edd`，规则包 `h-install-poc@0.2.0` `48034691dfe4186c4d167f796556430fb6fe4ea33b2157ca2511a20296a4a599`。

## 前提

1. 载荷里按顺序出现函数名和字节，就被当成已经发生的、方向已知的调用。`P-SESS-ENTERED` 等正则是 `ReceiveProxyMessage[\s\S]*payload:\s+50 02`，不要求这是导出里的调用头。
2. 缺 attempt id 等于与任何 attempt 相容。`attemptsCompatible` 在任一侧为空时返回 true。
3. 唯一 Install 配对用请求的 occurrence 覆盖请求上已经抽出的 `correlator:`。业务 token 和调用 occurrence 被写成同一个字段。

## 反证

- 请求和 `SendData … 31 01 21 03` 都写 `correlator:same` 时，父命题 UNKNOWN。2103 仍是 `same`，Accept 已被改成 `0:1`。
- 已有 `RETRY_BEGIN correlator:a2`，2103 不带 correlator，父命题仍 TRUE。缺归属被接到了唯一的 Accept 上。
- `operator note: maybe ReceiveProxyMessage later sa: 0x16e2 payload:  50 02` 与 Accept 同 episode，父命题 TRUE，叶子含 `EcuProgSession`。这不是 `| ReceiveProxyMessage sa: … ta: … size: … payload:` 这种导出调用。

pv093 全文里 44 条 `10 02` 和 44 条 `50 02` 都符合 `| SendData|ReceiveProxyMessage sa: 0x… ta: 0x… size: N payload:`。另有 12413 条 `SendData` 是 `register!` / `failed`，没有这条调用头。17 条 InstallReq 和 17 条 InstallRes 都是 `[DEBUG] install : N # …`。叙述句不在这两组里。

唯一调用且 2103 无 correlator 仍应 TRUE：episode 里只有一个 attempt，缺归属可以唯一归到这一次，不靠时间最近。两个 attempt 时缺归属保持候选，不闭合。
