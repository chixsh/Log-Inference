# DEMO TEST DATA — U1 fixture

This file is labeled test data for the result view. It is not a vehicle analysis, not Skill output, and not a validation result.

A later sentence mentions HIGH and 高 so a reader might guess a tier. The optional summary must stay 未提供.

期望路径 / 观测路径（正文，不是单独字段）：DEMO-HOP expected step；DEMO-HOP observed step.

## A 硬事实

1. **(A1)** DEMO anchor only. No log position is attached.
2. **A2** Second fixture fact. See [A heading](#a-硬事实) and [verification.log](verification.log).

```mermaid
sequenceDiagram
    participant DemoA
    participant DemoB
    DemoA->>DemoB: DEMO hello
```

## B 推断

Body prose is not a confidence tier.

## C 缺口

- DEMO gap
- Ignore [external](https://example.invalid/evidence) and [script](javascript:alert(1)).

<script>alert("xss")</script>

## D 备选场景

- DEMO fork

## E 天花板

| 范围 | 说明 |
|------|------|
| FA 内 | fixture text only |

![remote](https://example.invalid/x.svg)
