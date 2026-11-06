"use client";

import { Component, useEffect, useId, useState, type ReactNode } from "react";
import { renderPeleDiagram } from "@/lib/pele-diagram";

export function PeleDiagram({ source }: { source: string }) {
  return (
    <DiagramBoundary source={source}>
      <PeleDrawing source={source} />
    </DiagramBoundary>
  );
}

function PeleDrawing({ source }: { source: string }) {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const [svg, setSvg] = useState<string | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    setSvg(null);
    setFailed(null);
    const body = source.trim();
    if (!body) {
      setFailed("This diagram is empty.");
      return;
    }
    try {
      const drawn = renderPeleDiagram(body, `u1${reactId}`);
      if (!cancel) setSvg(drawn.svg);
    } catch (error) {
      if (!cancel) setFailed(error instanceof Error ? error.message : "Pele could not draw this diagram.");
    }
    return () => {
      cancel = true;
    };
  }, [reactId, source]);

  if (failed) {
    return <DiagramSource source={source} note={failed} />;
  }
  if (!svg) {
    return <DiagramSource source={source} note="Drawing diagram with Pele… the original source stays visible." />;
  }
  return (
    <figure className="my-3 space-y-2">
      <div
        className="pele-host overflow-auto rounded-lg border border-line bg-[#070d18] p-3 [&_svg]:h-auto [&_svg]:max-w-full"
        data-testid="pele-svg"
        dangerouslySetInnerHTML={{ __html: svg }}
      />
      <details className="rounded-lg border border-line bg-[#070d18] px-3 py-2 text-xs text-muted">
        <summary className="cursor-pointer">Diagram source</summary>
        <pre className="mt-2 overflow-auto whitespace-pre-wrap font-mono text-[12px] leading-5 text-[#d5deea]">{source}</pre>
      </details>
    </figure>
  );
}

function DiagramSource({ source, note }: { source: string; note: string }) {
  return (
    <figure className="my-3 rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2" data-testid="diagram-fallback">
      <figcaption className="whitespace-pre-wrap text-xs text-amber-100/90">{note}</figcaption>
      <pre className="mt-2 overflow-auto whitespace-pre-wrap font-mono text-[12px] leading-5 text-[#d5deea]">{source}</pre>
    </figure>
  );
}

class DiagramBoundary extends Component<{ source: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(): { failed: boolean } {
    return { failed: true };
  }

  componentDidUpdate(prev: { source: string }): void {
    if (prev.source !== this.props.source && this.state.failed) {
      this.setState({ failed: false });
    }
  }

  render() {
    if (this.state.failed) {
      return (
        <DiagramSource
          source={this.props.source}
          note="The diagram renderer failed. The original source is below. The rest of the report is unchanged."
        />
      );
    }
    return this.props.children;
  }
}
