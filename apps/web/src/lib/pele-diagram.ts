import { render } from "pele";

/**
 * Published package fact: npm `pele@1.13.0` (MIT, no runtime dependencies).
 * A separate checkout of https://github.com/obsidianmd/pele.git at
 * 3a2f075ee0c3d914f0fad3545fc0f193693975ac has the commit subject
 * "Release: 1.13.0". Those two checks are independent. This tree does not
 * prove the npm tarball matches that git revision.
 *
 * Diagram bytes are shown only inside a sandboxed srcdoc iframe. This module
 * does not decide safety by rejecting SVG substrings.
 */
export const PELE_PACKAGE_VERSION = "1.13.0";

export const DIAGRAM_FRAME_CSP =
  "default-src 'none'; style-src 'unsafe-inline'; img-src 'none'; font-src 'none'; connect-src 'none'; frame-src 'none'; object-src 'none'; media-src 'none'; base-uri 'none'; form-action 'none'";

/** Application style for the frame document. It is not built from report text. */
const FRAME_STYLE = `
html, body { margin: 0; background: #070d18; color: #e7eef8; }
body { padding: 8px; }
svg { max-width: 100%; height: auto; }
svg {
  --pele-bg: #070d18;
  --pele-fg: #e7eef8;
  --pele-muted: #8ea0bd;
  --pele-line: #9eb0c9;
  --pele-surface: #121c33;
  --pele-surface-alt: #1a2742;
  --pele-border: #35548a;
  --pele-accent: #7dd3fc;
}
`;

export interface DiagramFrameElement {
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
  srcdoc: string;
}

export function sandboxAllowsNothing(value: string | null): boolean {
  if (value === null) return false;
  return value.trim().split(/\s+/).filter(Boolean).length === 0;
}

export function buildDiagramSrcdoc(svg: string): string {
  return `<!DOCTYPE html><html><head><meta http-equiv="Content-Security-Policy" content="${DIAGRAM_FRAME_CSP}"><style>${FRAME_STYLE}</style></head><body>${svg}</body></html>`;
}

/**
 * Puts a drawing in a frame only when the sandbox attribute is present and empty.
 * An empty sandbox grants no flags, including no allow-scripts and no allow-same-origin.
 * `srcdoc` is assigned as a DOM property, not concatenated into host markup.
 */
export function assignDiagramFrame(frame: DiagramFrameElement, svg: string): void {
  frame.removeAttribute("allow");
  frame.setAttribute("sandbox", "");
  const sandbox = frame.getAttribute("sandbox");
  if (!sandboxAllowsNothing(sandbox)) {
    throw new Error("Diagram frame sandbox is not empty, so the drawing was not loaded.");
  }
  frame.srcdoc = buildDiagramSrcdoc(svg);
}

export function renderPeleDiagram(source: string, idPrefix: string): { svg: string; mermaidType: string } {
  const result = render(source, {
    links: false,
    images: false,
    idPrefix,
  });
  const svg = result.svg.trim();
  if (!svg.startsWith("<svg") && !/^<\?xml[^>]*>\s*<svg/i.test(svg)) {
    throw new Error("Pele did not return an SVG document.");
  }
  return { svg: result.svg, mermaidType: result.mermaidType };
}
