# DEMO TEST DATA — malformed diagram

Labeled test data. Not a vehicle analysis. One bad chart must leave this sentence and the sections below readable.

## A 硬事实

Text before the charts. Anchor **(A1)** stays text.

```mermaid
sequenceDiagram
    participant DemoA
    participant DemoB
    DemoA->>DemoB: DEMO ok
```

```mermaid
sequenceDiagram
    Note over DemoA,DemoB,DemoC: illegal three-actor note
    this is not mermaid :::
```

<img src=x onerror="alert(1)">

## B 推断

Still readable after the bad chart.

## C 缺口

## D 备选场景

## E 天花板
