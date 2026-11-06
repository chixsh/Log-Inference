/**
 * Result-page display rules for U1.
 *
 * report.md bytes come from the existing artifact route. This module does not
 * invent a report from result.json, and it does not treat task lifecycle or a
 * result.json match flag as a verification verdict.
 *
 * Entrypoint selection mirrors `agentBackend()` in
 * apps/api/src/container-runtime.ts. The task API does not return that choice.
 * Skill id and report prose are not inputs.
 */

export type ReportPhase = "loading" | "present" | "absent" | "error";

export type AuthorTier = "HIGH" | "MED" | "LOW" | "未提供";

export interface AuthorLine {
  conclusion: string;
  tier: AuthorTier;
}

export interface DisplayVerification {
  conclusion: string;
  tier: AuthorTier;
  /** This page never promotes lifecycle or result.json into a pass/fail. */
  systemVerdict: "未提供";
}

export type ImpliedEntrypoint = "v1-stub" | "acp-adapter";

export type InlineNode =
  | { type: "text"; text: string }
  | { type: "code"; text: string }
  | { type: "strong"; children: InlineNode[] }
  | { type: "em"; children: InlineNode[] }
  | { type: "link"; label: InlineNode[]; dest: string };

export type Block =
  | { type: "heading"; level: number; id: string; children: InlineNode[] }
  | { type: "paragraph"; children: InlineNode[] }
  | { type: "list"; ordered: boolean; items: InlineNode[][] }
  | { type: "quote"; lines: InlineNode[][] }
  | { type: "table"; header: InlineNode[][]; rows: InlineNode[][][] }
  | { type: "hr" }
  | { type: "fence"; lang: string; text: string };

export interface ParsedReport {
  blocks: Block[];
  headingIds: Set<string>;
}

export interface EvidenceContext {
  headingIds: ReadonlySet<string>;
  artifactNames: ReadonlySet<string>;
  taskId: string;
}

const EXPLICIT_AUTHOR_LINE = /^#\s+(.+?)\s+·\s+(HIGH|MED|LOW)$/;
const UNSAFE_SVG =
  /<\s*script\b|<\s*foreignObject\b|<\s*iframe\b|<\s*embed\b|<\s*object\b|<\s*link\b|<\s*a\b|javascript\s*:|data\s*:\s*text\/html|\son[a-z]+\s*=/i;

export function classifyReportFetch(input: {
  taskLoaded: boolean;
  artifactNames: readonly string[] | null;
  httpStatus: number | null;
  networkError: boolean;
}): ReportPhase {
  if (!input.taskLoaded || input.artifactNames === null) return "loading";
  const listed = input.artifactNames.includes("report.md");
  if (!listed) return "absent";
  if (input.networkError) return "error";
  if (input.httpStatus === null) return "loading";
  if (input.httpStatus === 404) return "absent";
  if (input.httpStatus >= 200 && input.httpStatus < 300) return "present";
  return "error";
}

/**
 * Optional display enhancement. Only an explicit first line of the form
 * `# <conclusion> · HIGH|MED|LOW` is recognized. Body prose, later headings,
 * and result.json are not consulted.
 */
export function recognizeLeadingSummary(markdown: string): AuthorLine {
  const withoutBom = markdown.replace(/^\uFEFF/, "");
  const first = withoutBom.split(/\r?\n/).find((line) => line.trim().length > 0)?.trim() ?? "";
  const match = EXPLICIT_AUTHOR_LINE.exec(first);
  if (!match) return { conclusion: "未提供", tier: "未提供" };
  const conclusion = match[1].trim();
  if (!conclusion) return { conclusion: "未提供", tier: "未提供" };
  const tier = match[2];
  if (tier !== "HIGH" && tier !== "MED" && tier !== "LOW") return { conclusion: "未提供", tier: "未提供" };
  return { conclusion, tier };
}

export function displayVerification(input: {
  reportMarkdown: string | null;
  taskStatus: string;
  resultJsonText: string | null;
}): DisplayVerification {
  void input.taskStatus;
  void input.resultJsonText;
  if (input.reportMarkdown === null) {
    return { conclusion: "未提供", tier: "未提供", systemVerdict: "未提供" };
  }
  const author = recognizeLeadingSummary(input.reportMarkdown);
  return { conclusion: author.conclusion, tier: author.tier, systemVerdict: "未提供" };
}

/** Same model-id condition as `agentBackend()` — not an API field. */
export function impliedEntrypoint(modelId: string): ImpliedEntrypoint {
  if (modelId === "grok-4.7" || modelId.startsWith("grok-")) return "acp-adapter";
  if (modelId === "qmodel_38max") return "acp-adapter";
  return "v1-stub";
}

export function entrypointCopy(modelId: string): { entrypoint: ImpliedEntrypoint; title: string; detail: string } {
  const entrypoint = impliedEntrypoint(modelId);
  if (entrypoint === "acp-adapter") {
    return {
      entrypoint,
      title: "ACP adapter selected",
      detail: `Model id ${modelId} selects agent-adapter.mjs in container-runtime.ts. The task API has no field proving that CLI loaded the Skill body or that a model validated a conclusion. Skill id is not this signal.`,
    };
  }
  return {
    entrypoint,
    title: "V1 stub (simulated)",
    detail: `Model id ${modelId || "(empty)"} selects agent-stub.mjs. The stub writes demo result.json and report.md. That is not Skill execution and not model validation. Skill id is not this signal.`,
  };
}

export function parseReportMarkdown(source: string): ParsedReport {
  const text = source.replace(/^\uFEFF/, "").replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = text.split("\n");
  const blocks: Block[] = [];
  const used = new Set<string>();
  let index = 0;

  while (index < lines.length) {
    const line = lines[index];
    if (line.trim() === "") {
      index += 1;
      continue;
    }

    const opened = fenceMarker(line);
    if (opened) {
      const body: string[] = [];
      index += 1;
      while (index < lines.length && !fenceCloses(lines[index], opened)) {
        body.push(lines[index]);
        index += 1;
      }
      if (index < lines.length) index += 1;
      blocks.push({ type: "fence", lang: fenceLang(opened.info), text: body.join("\n") });
      continue;
    }

    const heading = /^(#{1,6})\s+(.*?)\s*$/.exec(line);
    if (heading) {
      const children = parseInline(heading[2]);
      const id = uniqueHeadingId(inlinePlain(children), used);
      blocks.push({ type: "heading", level: heading[1].length, id, children });
      index += 1;
      continue;
    }

    if (/^(\*\s*\*\s*\*|-{3,}|_{3,})\s*$/.test(line)) {
      blocks.push({ type: "hr" });
      index += 1;
      continue;
    }

    if (looksLikeTableStart(line, lines[index + 1])) {
      const header = splitRow(line).map((cell) => parseInline(cell));
      index += 2;
      const rows: InlineNode[][][] = [];
      while (index < lines.length && lines[index].includes("|") && lines[index].trim() !== "") {
        rows.push(splitRow(lines[index]).map((cell) => parseInline(cell)));
        index += 1;
      }
      blocks.push({ type: "table", header, rows });
      continue;
    }

    if (/^>\s?/.test(line)) {
      const quote: InlineNode[][] = [];
      while (index < lines.length && /^>\s?/.test(lines[index])) {
        quote.push(parseInline(lines[index].replace(/^>\s?/, "")));
        index += 1;
      }
      blocks.push({ type: "quote", lines: quote });
      continue;
    }

    const list = listItem(line);
    if (list) {
      const ordered = list.ordered;
      const items: InlineNode[][] = [];
      while (index < lines.length) {
        const item = listItem(lines[index]);
        if (!item) break;
        items.push(parseInline(item.text));
        index += 1;
      }
      blocks.push({ type: "list", ordered, items });
      continue;
    }

    const para: string[] = [];
    while (index < lines.length && lines[index].trim() !== "" && !startsBlock(lines, index)) {
      para.push(lines[index]);
      index += 1;
    }
    blocks.push({ type: "paragraph", children: parseInline(para.join(" ")) });
  }

  return { blocks, headingIds: used };
}

export function inlinePlain(nodes: InlineNode[]): string {
  return nodes
    .map((node) => {
      if (node.type === "text" || node.type === "code") return node.text;
      if (node.type === "link") return inlinePlain(node.label);
      return inlinePlain(node.children);
    })
    .join("");
}

/**
 * A navigable href only when the destination is an in-report heading that this
 * parse actually emitted, or a filename on this task's artifact list.
 * Fragments on artifact filenames are not verifiable positions, so those links
 * stay text. External, script, and path-shaped destinations stay text.
 */
export function resolveEvidenceHref(dest: string, ctx: EvidenceContext): string | null {
  let raw = dest.trim();
  if (!raw || /[\u0000-\u001f]/.test(raw) || /[<>"'&]/.test(raw)) return null;
  try {
    raw = decodeURIComponent(raw);
  } catch {
    return null;
  }
  if (/[<>"'&]/.test(raw)) return null;
  const compact = raw.replace(/[\u0000-\u0020]+/g, "");
  if (/^[a-z][a-z0-9+.-]*:/i.test(compact)) return null;
  if (raw.startsWith("#")) {
    const id = raw.slice(1);
    if (!id || !ctx.headingIds.has(id)) return null;
    return `#${id}`;
  }
  if (raw.startsWith("//") || raw.startsWith("/") || raw.startsWith("\\") || raw.includes("\\") || raw.includes("..")) {
    return null;
  }
  const hash = raw.indexOf("#");
  if (hash !== -1) return null;
  if (!raw || raw.includes("/")) return null;
  if (!ctx.artifactNames.has(raw)) return null;
  if (!/^[0-9a-f-]{36}$/i.test(ctx.taskId)) return null;
  return `/api/v1/tasks/${ctx.taskId}/artifacts/${encodeURIComponent(raw)}`;
}

/** Second gate after Pele. Pele's own escaping is not treated as sufficient to insert markup. */
export function diagramSvgIsSafe(svg: string): boolean {
  const trimmed = svg.trim();
  if (!trimmed.startsWith("<svg") && !/^<\?xml[^>]*>\s*<svg/i.test(trimmed)) return false;
  if (UNSAFE_SVG.test(trimmed)) return false;
  return true;
}

export function uniqueHeadingId(text: string, used: Set<string>): string {
  const base =
    text
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "-")
      .replace(/[^\p{L}\p{N}_-]+/gu, "")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "") || "section";
  let id = base;
  let n = 2;
  while (used.has(id)) {
    id = `${base}-${n}`;
    n += 1;
  }
  used.add(id);
  return id;
}

function startsBlock(lines: string[], index: number): boolean {
  const line = lines[index];
  if (fenceMarker(line)) return true;
  if (/^(#{1,6})\s+/.test(line)) return true;
  if (/^(\*\s*\*\s*\*|-{3,}|_{3,})\s*$/.test(line)) return true;
  if (looksLikeTableStart(line, lines[index + 1])) return true;
  if (/^>\s?/.test(line)) return true;
  if (listItem(line)) return true;
  return false;
}

function fenceMarker(line: string): { char: string; len: number; info: string } | null {
  const match = /^(```+|~~~+)\s*(.*)$/.exec(line);
  if (!match) return null;
  return { char: match[1][0], len: match[1].length, info: match[2].trim() };
}

function fenceCloses(line: string, opened: { char: string; len: number }): boolean {
  const trimmed = line.trim();
  if (trimmed.length < opened.len) return false;
  return trimmed.split("").every((char) => char === opened.char);
}

function fenceLang(info: string): string {
  const token = info.split(/\s+/)[0] ?? "";
  return token.toLowerCase();
}

function looksLikeTableStart(line: string, next: string | undefined): boolean {
  if (!next || !line.includes("|")) return false;
  return /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)+\|?\s*$/.test(next);
}

function splitRow(line: string): string[] {
  const trimmed = line.trim().replace(/^\|/, "").replace(/\|$/, "");
  return trimmed.split("|").map((cell) => cell.trim());
}

function listItem(line: string): { ordered: boolean; text: string } | null {
  const ordered = /^(\s*)\d+[.)]\s+(.*)$/.exec(line);
  if (ordered) return { ordered: true, text: ordered[2] };
  const bullet = /^(\s*)[-*+]\s+(.*)$/.exec(line);
  if (bullet) return { ordered: false, text: bullet[2] };
  return null;
}

function parseInline(input: string, depth = 0): InlineNode[] {
  if (depth > 6) return [{ type: "text", text: input }];
  const out: InlineNode[] = [];
  let buf = "";
  const flush = () => {
    if (!buf) return;
    out.push({ type: "text", text: buf });
    buf = "";
  };
  for (let i = 0; i < input.length; i += 1) {
    if (input[i] === "`") {
      const end = input.indexOf("`", i + 1);
      if (end > i + 1) {
        flush();
        out.push({ type: "code", text: input.slice(i + 1, end) });
        i = end;
        continue;
      }
    }
    if (input.startsWith("**", i)) {
      const end = input.indexOf("**", i + 2);
      if (end !== -1) {
        flush();
        out.push({ type: "strong", children: parseInline(input.slice(i + 2, end), depth + 1) });
        i = end + 1;
        continue;
      }
      buf += "*";
      continue;
    }
    if (input[i] === "*" && input[i + 1] !== "*") {
      const end = input.indexOf("*", i + 1);
      const inner = end === -1 ? "" : input.slice(i + 1, end);
      if (end !== -1 && inner.length > 0 && inner.length < 240 && !inner.startsWith(" ") && !inner.endsWith(" ") && !inner.includes("`")) {
        flush();
        out.push({ type: "em", children: parseInline(inner, depth + 1) });
        i = end;
        continue;
      }
    }
    if (input[i] === "!" && input[i + 1] === "[") {
      const image = readLink(input, i + 1);
      if (image) {
        flush();
        out.push({ type: "text", text: image.labelText ? `${image.labelText} (${image.dest})` : image.dest });
        i = image.end - 1;
        continue;
      }
    }
    if (input[i] === "[") {
      const link = readLink(input, i);
      if (link) {
        flush();
        out.push({ type: "link", label: parseInline(link.labelText, depth + 1), dest: link.dest });
        i = link.end - 1;
        continue;
      }
    }
    buf += input[i];
  }
  flush();
  return out;
}

function readLink(input: string, start: number): { labelText: string; dest: string; end: number } | null {
  if (input[start] !== "[") return null;
  const close = input.indexOf("](", start + 1);
  if (close === -1 || close - start > 500) return null;
  const labelText = input.slice(start + 1, close);
  if (labelText.includes("\n")) return null;
  let depth = 1;
  for (let i = close + 2; i < input.length; i += 1) {
    const char = input[i];
    if (char === "\n" || i - close > 2000) return null;
    if (char === "(") depth += 1;
    else if (char === ")") {
      depth -= 1;
      if (depth === 0) {
        return { labelText, dest: input.slice(close + 2, i), end: i + 1 };
      }
    }
  }
  return null;
}
