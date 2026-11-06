# 回放清单

投影是 `GenerateCandidates` 在规则包 `h-install-poc@0.2.0` 上的输出，不是人工金标，也不是旧报告。旧报告和 0.1.0 投影的差异见 `DIFF.md`。原文留在私有输入，不在本目录。

| 角色 | 字节 | sha256 | 本轮 |
|------|------|--------|------|
| pv093 `logtext.txt`（用户 zip 内全文，不是 `lt.txt`） | 29138595 | `1433ca424638f3f73ed37db4acb470a0b73fa8c7c6a800ef7c2b0cabe6346368` | 已全量解析 |
| a19g `logtext.txt` | 2714151 | `bc1e59dc7612f400304dd2128bdaf0e72150398e87d64511d96dc3d8298725db` | 已全量解析 |
| blind1 L1 CSM | 2962122 | `47a60a07f31d0f9df9442bd44c687ecab34794451e0e064a12113f654830706d` | NOT RUN。魔数 `44 4c 54 01`。台架/mock，不提升为合同 |
| blind1 L2 FAS | 3465576 | `93e5ddf92966b60a77e43a4674109f7450c321a67765ed5a38d1affc139b75fb` | NOT RUN |
| blind1 L3 OTDA/OTAM | 3768002 | `38ade340dfa7d0928b9f59441e1aa5172a630a61ea5231856bae0407b39ab873` | NOT RUN |
| blind1 L4 UCMM | 1867079 | `96c7dfd266a971f2a23c91e9bac674adf12343e6405e8d490476dbfb462275fc` | NOT RUN |

交接包（父级实算，本环境复核一致）：

| 包 | 字节 | sha256 |
|----|------|--------|
| ASSETS-INDEX | 8022 | `fc194e8c502e2e4b388855835201f856449cccd2136c566576eae170347ea20d` |
| raw zip | 4499624 | `3e1e632a1795f581f3cf40a9a1ad90151fef2000243dea6ad7a90efe2f0380ea` |
| comparison zip | 52087 | `e3fa878d1f96a49897d867d25e7de44963b571f29bc5631a2397175694744f45` |
| pv093 内层 zip | 2568549 | `198448fc4df9d12e3791e982a3e9c1d52101609104355bae9fb0885c7d64f64e` |

投影文件：

| 文件 | 含义 |
|------|------|
| `pv093.projection.json` | 全文派生，无显式 scope |
| `pv093.incident-task.projection.json` | 显式 task `938702029874658304`。无 task 的 `10 02` 仍留在 bundle 内，不并进该 task |
| `a19g.projection.json` | 全文派生 |

正则没有在投影 JSON 里扫到 `OTA_LAB_VIN`、`PRIVATE KEY`、`password`、`secret`。这不是完整的泄密证明。a19g 原文有 device/key 字段，blind1 L3 有 VIN/lab-vin 提及；两者的原文都没有写入这些 JSON。
