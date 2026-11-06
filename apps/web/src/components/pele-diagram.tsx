"use client";

import { Component, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { assignDiagramFrame, renderPeleDiagram } from "@/lib/pele-diagram";

export function PeleDiagram({ source, large = false }: { source: string; large?: boolean }) {
  return (
    <DiagramBoundary source={source}>
      <PeleDrawing source={source} large={large} />
    </DiagramBoundary>
  );
}

function PeleDrawing({ source, large }: { source: string; large: boolean }) {
  const reactId = useId().replace(/[^a-zA-Z0-9]/g, "");
  const frameRef = useRef<HTMLIFrameElement>(null);
  const [failed, setFailed] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const [opened, setOpened] = useState(false);
  const [height, setHeight] = useState(large ? 880 : 420);
  const visible = large ? opened && shown : shown;
  const collapsed = large && !opened;

  useEffect(() => {
    const frame = frameRef.current;
    if (!frame) return;
    if (large && !opened) return;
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
  }, [large, opened, reactId, source]);

  return (
    <figure className="my-3 space-y-2">
      {large ? (
        <div className="flex flex-wrap items-center gap-3 text-xs text-muted">
          <button
            type="button"
            className="rounded-md border border-line px-2 py-1 text-sky-300 hover:text-sky-200"
            data-testid="diagram-expand"
            onClick={() => setOpened((value) => !value)}
          >
            {opened ? "收起完整时序" : "展开完整时序"}
          </button>
          {opened ? (
            <label className="inline-flex items-center gap-2">
              图高
              <input
                type="range"
                min={640}
                max={1400}
                step={20}
                value={height}
                data-testid="diagram-height"
                onChange={(event) => setHeight(Number(event.target.value))}
              />
              <span>{height}px</span>
            </label>
          ) : (
            <span data-testid="diagram-collapsed-hint">
              {failed
                ? "完整时序画不出来。展开后可以阅读完整原文。"
                : "完整图默认收起。展开后的高度可调，不停留在 420px。"}
            </span>
          )}
        </div>
      ) : null}
      <div data-testid={large ? "diagram-collapsible" : undefined} hidden={collapsed}>
      <iframe
        ref={frameRef}
        title={large ? "完整时序" : "Diagram"}
        sandbox=""
        referrerPolicy="no-referrer"
        scrolling="yes"
        data-testid={large ? "diagram-frame-full" : "diagram-frame"}
        style={visible ? { height } : undefined}
        className={`w-full rounded-lg border border-line bg-[#070d18] ${visible ? "" : "hidden"}`}
      />
      {failed ? <DiagramSource source={source} note={failed} /> : null}
      {!failed && !large && !shown ? <DiagramSource source={source} note="Drawing diagram with Pele… the original source stays visible." /> : null}
      {!failed && large && opened && !shown ? (
        <DiagramSource source={source} note="Drawing diagram with Pele… the original source stays visible." />
      ) : null}
      {large && !opened && !failed ? (
        <pre data-testid="diagram-collapsed-source" className="hidden">
          {source}
        </pre>
      ) : null}
      {shown ? (
        <details className="rounded-lg border border-line bg-[#070d18] px-3 py-2 text-xs text-muted">
          <summary className="cursor-pointer">Diagram source</summary>
          <pre className="mt-2 overflow-auto whitespace-pre-wrap font-mono text-[12px] leading-5 text-[#d5deea]">{source}</pre>
        </details>
      ) : null}
      </div>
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
