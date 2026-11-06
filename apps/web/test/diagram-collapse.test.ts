import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { PeleDiagram } from "../src/components/pele-diagram";

const fence = `sequenceDiagram\n    Note over A,B,C: FULL_FENCE_TOKEN ${"x".repeat(240)}`;

describe("full-diagram collapse", () => {
  it("keeps the raw fence inside the collapsed panel and shows only a short hint", () => {
    const html = renderToStaticMarkup(createElement(PeleDiagram, { source: fence, large: true }));
    expect(html).toContain('data-testid="diagram-collapsed-hint"');
    const hint = html.split('data-testid="diagram-collapsed-hint"')[1]?.split("</span>")[0] ?? "";
    expect(hint).toContain("完整图默认收起");
    expect(hint).not.toContain("FULL_FENCE_TOKEN");
    expect(html).toMatch(/data-testid="diagram-collapsible"[^>]*hidden/);
    const panel = html.split('data-testid="diagram-collapsible"')[1] ?? "";
    expect(panel).toContain("FULL_FENCE_TOKEN");
    expect(panel).toContain('data-testid="diagram-collapsed-source"');
  });

  it("keeps a legacy inline diagram out of the full-diagram collapse", () => {
    const html = renderToStaticMarkup(createElement(PeleDiagram, { source: "legacy inline token", large: false }));
    expect(html).not.toContain("diagram-collapsible");
    expect(html).not.toContain("diagram-collapsed-hint");
    expect(html).toContain("legacy inline token");
    expect(html).toContain('data-testid="diagram-fallback"');
  });
});
