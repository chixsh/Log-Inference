# `@vtask/stable-candidate-poc`

隔离的 H-INSTALL 待验证集原型。不接入 Web、API 或 ACP，不修改 Skill / SoT。

公开入口：`GenerateCandidates`（`src/index.ts`）。规则包版本 `h-install-poc@0.3.0`。

```bash
pnpm --filter @vtask/stable-candidate-poc exec tsx src/cli.ts \
  --bundle /path/to/logtext.txt \
  --sha256 <64 hex> \
  --out /tmp/projection.json
```

可选：`--scope '{"tasks":["..."]}'`、`--config '{"ipdsBatteryEarlyStop":true}'`、`--budget 1`、`--no-envelope`。

退出码：`0` ok，`2` incomplete，`3` err。二进制 DLT（魔数 `DLT\x01`）直接 err。

真实日志不入库。回放时把交接 zip 指到环境变量：

```bash
POC_RAW_ZIP=/path/to/t182-cloud-input-raw-logs.zip \
  pnpm --filter @vtask/stable-candidate-poc test
```

未设置 `POC_RAW_ZIP` 时，真实回放测试跳过，合成夹具仍会跑。设计见 `DESIGN.md`。投影见 `replay/`。
