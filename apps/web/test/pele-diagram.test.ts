import { render } from "pele";
import { describe, expect, it } from "vitest";
import { PELE_VERSION, renderPeleDiagram } from "../src/lib/pele-diagram";

const SEQUENCE = `sequenceDiagram
    participant DemoA
    participant DemoB
    DemoA->>DemoB: DEMO hello
    Note over DemoA: fixture note`;

describe("Pele diagram renderer", () => {
  it("uses pele 1.13.0 and draws a sequenceDiagram without links", () => {
    expect(PELE_VERSION).toBe("1.13.0");
    const drawn = renderPeleDiagram(SEQUENCE, "fixture");
    expect(drawn.mermaidType).toBe("sequence");
    expect(drawn.svg.trim().startsWith("<svg")).toBe(true);
    expect(drawn.svg).not.toMatch(/<\s*script/i);
    expect(drawn.svg).not.toMatch(/<\s*a\b/i);
    expect(drawn.svg).not.toMatch(/javascript\s*:/i);
    expect(drawn.svg).not.toMatch(/foreignObject/i);
  });

  it("leaves a malformed sequence diagram unrendered", () => {
    expect(() =>
      renderPeleDiagram(
        `sequenceDiagram
    Note over DemoA,DemoB,DemoC: illegal three-actor note
    this is not mermaid :::`,
        "bad",
      ),
    ).toThrow(/Expecting 'TXT'/);
  });

  it("does not insert javascript or https click targets", () => {
    const source = `flowchart LR
    A[hi] --> B[ok]
    click A "javascript:alert(1)"
    click B "https://example.invalid/evidence"`;
    const blocked = render(source, { links: false, images: false });
    expect(blocked.links).toEqual([]);
    expect(blocked.svg).not.toMatch(/href=/i);
    const inserted = renderPeleDiagram(source, "clicks");
    expect(inserted.svg).not.toMatch(/<\s*a\b/i);
    expect(inserted.svg).not.toMatch(/javascript\s*:/i);
    expect(inserted.svg).not.toMatch(/example\.invalid/);
  });

  it("does not keep a script tag from a sequence message", () => {
    const drawn = renderPeleDiagram(
      `sequenceDiagram
    participant A
    participant B
    A->>B: <script>alert(1)</script>`,
      "html",
    );
    expect(drawn.svg).not.toMatch(/<\s*script/i);
    expect(drawn.svg).not.toMatch(/onerror/i);
  });
});
