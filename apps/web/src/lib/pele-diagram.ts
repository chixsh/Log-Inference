import { render } from "pele";
import { diagramSvgIsSafe } from "@/lib/report-view";

/**
 * Pele 1.13.0 (obsidianmd/pele @ 3a2f075ee0c3d914f0fad3545fc0f193693975ac).
 * Links and images are off: diagram authors must not navigate or fetch.
 * Icons and math are not supplied: Pele inserts icon markup unfiltered, and
 * math can emit foreignObject HTML. Mermaid.js is not a fallback.
 */
export const PELE_VERSION = "1.13.0";

export function renderPeleDiagram(source: string, idPrefix: string): { svg: string; mermaidType: string } {
  const result = render(source, {
    links: false,
    images: false,
    idPrefix,
  });
  if (!diagramSvgIsSafe(result.svg)) {
    throw new Error("Pele returned SVG that this page will not insert.");
  }
  return { svg: result.svg, mermaidType: result.mermaidType };
}
