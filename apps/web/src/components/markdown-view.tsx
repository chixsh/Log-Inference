"use client";

import type { ReactNode } from "react";
import { PeleDiagram } from "@/components/pele-diagram";
import {
  inlinePlain,
  isFullTimelineHeading,
  parseReportMarkdown,
  resolveEvidenceHref,
  type Block,
  type EvidenceContext,
  type InlineNode,
} from "@/lib/report-view";

export function MarkdownView({
  source,
  taskId,
  artifactNames,
}: {
  source: string;
  taskId: string;
  artifactNames: readonly string[];
}) {
  const parsed = parseReportMarkdown(source);
  const ctx: EvidenceContext = {
    headingIds: parsed.headingIds,
    artifactNames: new Set(artifactNames),
    taskId,
  };
  const rendered: ReactNode[] = [];
  let lastHeading = "";
  parsed.blocks.forEach((block, index) => {
    if (block.type === "heading") lastHeading = inlinePlain(block.children);
    const large = block.type === "fence" && block.lang === "mermaid" && isFullTimelineHeading(lastHeading);
    rendered.push(<BlockView key={index} block={block} ctx={ctx} large={large} />);
  });
  return (
    <div className="report-markdown space-y-3 px-4 py-4 text-sm leading-6 text-[#d5deea]" data-testid="report-rendered">
      {rendered}
    </div>
  );
}

function BlockView({ block, ctx, large = false }: { block: Block; ctx: EvidenceContext; large?: boolean }) {
  if (block.type === "heading") {
    const Tag = `h${block.level}` as "h1" | "h2" | "h3" | "h4" | "h5" | "h6";
    const size = block.level === 1 ? "text-xl" : block.level === 2 ? "text-lg" : "text-base";
    return (
      <Tag id={block.id} className={`${size} font-semibold tracking-tight text-text`}>
        <Inlines nodes={block.children} ctx={ctx} />
      </Tag>
    );
  }
  if (block.type === "paragraph") {
    return (
      <p>
        <Inlines nodes={block.children} ctx={ctx} />
      </p>
    );
  }
  if (block.type === "quote") {
    return (
      <blockquote className="border-l-2 border-[#35548a] pl-3 text-muted">
        {block.lines.map((line, index) => (
          <p key={index}>
            <Inlines nodes={line} ctx={ctx} />
          </p>
        ))}
      </blockquote>
    );
  }
  if (block.type === "list") {
    const Tag = block.ordered ? "ol" : "ul";
    return (
      <Tag className={block.ordered ? "list-decimal space-y-1 pl-5" : "list-disc space-y-1 pl-5"}>
        {block.items.map((item, index) => (
          <li key={index}>
            <Inlines nodes={item} ctx={ctx} />
          </li>
        ))}
      </Tag>
    );
  }
  if (block.type === "table") {
    return (
      <div className="overflow-auto">
        <table className="w-full border-collapse text-left text-xs">
          <thead>
            <tr>
              {block.header.map((cell, index) => (
                <th key={index} className="border border-line bg-white/5 px-2 py-1 font-semibold">
                  <Inlines nodes={cell} ctx={ctx} />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {block.rows.map((row, rowIndex) => (
              <tr key={rowIndex}>
                {row.map((cell, cellIndex) => (
                  <td key={cellIndex} className="border border-line px-2 py-1 align-top">
                    <Inlines nodes={cell} ctx={ctx} />
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
  }
  if (block.type === "hr") return <hr className="border-line" />;
  if (block.lang === "mermaid") return <PeleDiagram source={block.text} large={large} />;
  return <CodeFence lang={block.lang} text={block.text} />;
}

function CodeFence({ lang, text }: { lang: string; text: string }) {
  return (
    <pre className="overflow-auto rounded-lg border border-line bg-[#070d18] px-3 py-2 font-mono text-[12px] leading-5">
      {text.split("\n").map((line, index) => (
        <div key={index} className={fenceLineClass(lang, line)}>
          {line.length > 0 ? line : " "}
        </div>
      ))}
    </pre>
  );
}

function fenceLineClass(lang: string, line: string): string {
  if (lang !== "diff") return "whitespace-pre text-[#d5deea]";
  if (line.startsWith("+")) return "whitespace-pre bg-emerald-500/10 text-emerald-100";
  if (line.startsWith("-")) return "whitespace-pre bg-rose-500/10 text-rose-100";
  return "whitespace-pre text-[#d5deea]";
}

function Inlines({ nodes, ctx }: { nodes: InlineNode[]; ctx: EvidenceContext }): ReactNode {
  return nodes.map((node, index) => {
    if (node.type === "text") return <span key={index}>{node.text}</span>;
    if (node.type === "code") {
      return (
        <code key={index} className="rounded bg-white/10 px-1 py-0.5 font-mono text-[12px]">
          {node.text}
        </code>
      );
    }
    if (node.type === "strong") {
      return (
        <strong key={index} className="font-semibold text-text">
          <Inlines nodes={node.children} ctx={ctx} />
        </strong>
      );
    }
    if (node.type === "em") {
      return (
        <em key={index}>
          <Inlines nodes={node.children} ctx={ctx} />
        </em>
      );
    }
    const href = resolveEvidenceHref(node.dest, ctx);
    const label = <Inlines nodes={node.label} ctx={ctx} />;
    if (!href) {
      const plain = inlinePlain(node.label);
      return (
        <span key={index}>
          {label}
          {plain === node.dest ? null : <span className="text-faint"> ({node.dest})</span>}
        </span>
      );
    }
    return (
      <a key={index} href={href} className="text-sky-300 underline decoration-sky-300/40 underline-offset-2 hover:text-sky-200">
        {label}
      </a>
    );
  });
}
