"use client";

import { Component, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { assignDiagramFrame, renderPeleDiagram } from "@/lib/pele-diagram";

export function PeleDiagram({ source }: { source: string }) {
  return (
    <DiagramBoundary source={source}>
      <PeleDrawing source={source} />
    </DiagramBoundary>
  );
}

function PeleDrawing({ source }: { source: string }) {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [shown, setShown] = useState(false);

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    let cancel = false;
    setFailed(null);
    setShown(false);
    const body = source.trim();
    if (!body) {
      setFailed("This diagram is empty.");
      return;
    }
    try {
      const drawn = renderPeleDiagram(body, `u1${reactId}`);
      assignDiagramFrame(frame, drawn.svg);
      if (!cancel) setShown(true);
    } catch (error) {
      frame.removeAttribute("srcdoc");
      if (!cancel) setFailed(error instanceof Error ? error.message : "Pele could not draw this diagram.");
    }
    return () => {
      cancel = true;
    };
  }, [reactId, source]);

  return (
    <figure className="my-3 space-y-2">
      <iframe
        ref={frameRef}
        title="Diagram"
        sandbox=""
        referrerPolicy="no-referrer"
        scrolling="yes"
        data-testid="diagram-frame"
        className={`w-full rounded-lg border border-line bg-[#070d18] ${shown ? "h-[420px]" : "hidden"}`}
      />
      {failed ? <DiagramSource source={source} note={failed} /> : null}
      {!failed && !shown ? <DiagramSource source={source} note="Drawing diagram with Pele… the original source stays visible." /> : null}
      {shown ? (
        <details className="rounded-lg border border-line bg-[#070d18] px-3 py-2 text-xs text-muted">
          <summary className="cursor-pointer">Diagram source</summary>
          <pre className="mt-2 overflow-auto whitespace-pre-wrap font-mono text-[12px] leading-5 text-[#d5deea]">{source}</pre>
        </details>
      ) : null}
    </figure>
  );
}

function DiagramSource({ source, note }: { source: string; note: string }) {
  return (
    <figure className="rounded-lg border border-amber-500/30 bg-amber-500/5 px-3 py-2" data-testid="diagram-fallback">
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
