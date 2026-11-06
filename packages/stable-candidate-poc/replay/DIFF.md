# 与旧报告的差异

规则包 `h-install-poc@0.3.0` 相对 0.2.0：UDS 正叶子改为导出调用头 `| SendData|ReceiveProxyMessage sa: … ta: … size: … payload:`，Install 改为 `[DEBUG] install : N # …`。业务 `correlator:` 不再被 occurrence 覆盖。缺 attempt 只在 episode 里仅有一个 attempt 时闭合。pv093 的 44+44 条会话调用和 34 条 install 头都符合该格式，所以 17 个接口键和 53 个 flash UNKNOWN 槽不因收紧而消失。叙述句不再闭 α。

规则包 `h-install-poc@0.2.0` 相对 0.1.0 的语义原因，不是把预期改成新输出：

- `SendData` 的 `10 02` 只记 `SessionControlRequest`。它不再同时充当 `EcuProgSession` 和 `RealFlashRequest`。
- `ReceiveProxyMessage` 的 `50 02` 才记 `EcuProgSession`，目标取 `sa`。这 36 个地址与 `10 02` 的 `ta` 相同，所以进同一个无活动 id 的会话包络，叶子是 `SessionControlRequest` 加 `EcuProgSession`，没有 `RealFlashRequest`。它们不并进 17 个 Accept 槽，`flash_started` 仍全部 UNKNOWN。0.1.0 把单独的 `10 02` 写成那两个旧叶子，这是本版投影和旧投影的语义差别。
- `71 01 21 03` 只在接收方向记 `Uds2103Response`，不再记 `RealFlashRequest`。这两份全文没有这条 2103 应答。
- 并发 Install 在未完成请求多于一条且响应没有自己的关联字段时，不再按栈顶硬绑。这两份全文的 17 对深度都是 1，接口 TRUE 与证据 occurrence 保持独立预期里的那些键。

## 与旧报告的差异

旧报告来自 comparison zip 与仓内 `docs/domain/ota-scene-reconstruct/samples/`。它们不是金标。下面是这次生成器输出相对那些叙述的对照，标签为独立核读、待客户确认。

## pv093

全文 146289 条记录、147244 条续行、0 条无法按列解析、截断标记 28。APID 只有 `FAS` 和 `CSM`。缺 `OTDA`。没有合同终态，`window_closed = false`。这些和英文重建稿的模块、截断条数、窗末仍在查询是一致的；稿里一度写到 idx 146286，后文写到 146288。本解析最后下标按 146289 条计为 146288。不据此改判。

`nodeAddress` 十进制换成 16 位地址后，任务 `938702029874658304` 上有 8 次接口 Accept：`0x0765`、`0x063a`、`0x067b`、`0x063b`、`0x0632`、`0x071a`、`0x0724`、`0x0741`。与旧稿列举的 8 个 ECU 一致。另有前一任务 `938683028373109760` 的 9 次 Accept，其中含 `0x004f`。全文没有按客户窗裁剪。

这 17 次的 `iface_accepted` 是 TRUE，`flash_started` 全部是 UNKNOWN，没有 FALSE，也没有 TRUE。每条 Accept 槽都记了 `D-SILENCE:ACCEPT` 和 `R-GAP-02`。`0x004f` 另记 `RULE_GAP:CCU-H-INSTALL-UDS`。同地址上的 `payload: 10 02` 在另一个 SYMBOLIC 根里，只出现在 `weak_domains`，没有合成 \(\alpha\)。

旧稿把「接口 Success 但没有 RequestMessage」写成刷写没有开始，置信写到 High。那是有档推断。本投影不把它写成 `flash_started = FALSE`，也不写成 TRUE。缺 OTAM、目标 ECU 和 pcap 仍在 `quality.missing_module_groups` / 覆盖未完成里，不推断业务已停止。

## a19g

16299 条记录、1336 条续行，与仓内重建稿的条数一致。APID 为 `OTDA`、`UCMM`、`FAS`、`CSM`。三次 `****** 检查到新版本升级 ！！！*****` 是三条 CheckInvocation，`spawn_activity = false`。没有 `ProcessSwPackage initiated in fa`，没有 `31 01 2103`，没有 InstallRes。`flash_started` 为 UNKNOWN。两句 `TURN TO IDLE STATE` 没有 subTransferId，合成一个 PARTIAL 终态根，没有关闭某个 BOUND episode，`window_closed = false`。

旧稿的结论是车辆包传输态被切任务卡住、没有回到 IDLE。本 PoC 没有编译 H-CANCEL / H-END，不能复述或否定那个结论。检查句牵出未编译的 H-CHECK，所以 `rule_coverage_complete = false`。

## 没拿来当合同的东西

blind1 四份二进制只核对了字节和魔数，没有解析。重建稿写明其中有 `OTA_LAB_VIN` 和 mock。台架跳过或假成功不会写进规则包。

comparison zip 里的客户报告、参与者改写和 Pele 参考报告没有当作预期。`test/oracle.ts` 的合成预期是按合同手写的，不是把这次 JSON 贴回去。
