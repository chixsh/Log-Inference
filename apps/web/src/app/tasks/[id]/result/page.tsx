"use client";

import { Copy, Download, FileText, FolderArchive, RefreshCw } from "lucide-react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import type { TaskDetail } from "@vtask/shared";
import { JsonView } from "@/components/json-view";
import { MarkdownView } from "@/components/markdown-view";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { displayTaskId, formatBytes, formatUtc, shortId } from "@/lib/format";
import {
  classifyReportFetch,
  displayVerification,
  entrypointCopy,
  type ReportPhase,
} from "@/lib/report-view";

type LegacyPhase = "loading" | "present" | "absent" | "error";

export default function ResultPage() {
  const params = useParams<{ id: string }>();
  const id = params.id;
  const [task, setTask] = useState<TaskDetail | null>(null);
  const [taskError, setTaskError] = useState<string | null>(null);
  const [reportText, setReportText] = useState<string | null>(null);
  const [reportPhase, setReportPhase] = useState<ReportPhase>("loading");
  const [reportError, setReportError] = useState<string | null>(null);
  const [legacyText, setLegacyText] = useState<string | null>(null);
  const [legacyPhase, setLegacyPhase] = useState<LegacyPhase>("loading");
  const [legacyError, setLegacyError] = useState<string | null>(null);
  const [showOriginal, setShowOriginal] = useState(false);
  const [copied, setCopied] = useState(false);
  const [nowLabel, setNowLabel] = useState("");

  async function load() {
    setTaskError(null);
    setReportPhase("loading");
    setReportError(null);
    setLegacyPhase("loading");
    setLegacyError(null);
    let detail: TaskDetail;
    try {
      detail = await api<TaskDetail>(`/api/v1/tasks/${id}`);
      setTask(detail);
    } catch (err) {
      setTask(null);
      setTaskError(err instanceof Error ? err.message : "Could not load the task");
      setReportPhase("error");
      setReportError("Task details could not be loaded, so report.md was not read.");
      setLegacyPhase("error");
      setLegacyError("Task details could not be loaded, so result.json was not read.");
      return;
    }

    const names = detail.artifacts.map((item) => item.filename);
    if (!names.includes("report.md")) {
      setReportText(null);
      setReportPhase("absent");
    } else {
      try {
        const response = await fetch(`/api/v1/tasks/${id}/artifacts/report.md`, { cache: "no-store" });
        const phase = classifyReportFetch({
          taskLoaded: true,
          artifactNames: names,
          httpStatus: response.status,
          networkError: false,
        });
        setReportPhase(phase);
        if (phase === "present") {
          setReportText(await response.text());
          setReportError(null);
        } else {
          setReportText(null);
          setReportError(phase === "error" ? `report.md request returned HTTP ${response.status}.` : null);
        }
      } catch (err) {
        setReportText(null);
        setReportPhase("error");
        setReportError(err instanceof Error ? err.message : "Could not load report.md");
      }
    }

    try {
      const response = await fetch(`/api/v1/tasks/${id}/artifacts/result.json`, { cache: "no-store" });
      if (response.status === 404) {
        setLegacyText(null);
        setLegacyPhase("absent");
        return;
      }
      if (!response.ok) {
        setLegacyText(null);
        setLegacyPhase("error");
        setLegacyError(`result.json request returned HTTP ${response.status}.`);
        return;
      }
      setLegacyText(await response.text());
      setLegacyPhase("present");
    } catch (err) {
      setLegacyText(null);
      setLegacyPhase("error");
      setLegacyError(err instanceof Error ? err.message : "Could not load result.json");
    }
  }

  useEffect(() => {
    void load();
    // Reload stays on the button. The id is the only route input.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  useEffect(() => {
    const tick = () => setNowLabel(formatUtc(new Date().toISOString()));
    tick();
    const timer = setInterval(tick, 1000);
    return () => clearInterval(timer);
  }, []);

  const names = task?.artifacts.map((item) => item.filename) ?? [];
  const author = displayVerification({
    reportMarkdown: reportPhase === "present" ? reportText : null,
    taskStatus: task?.status ?? "",
    resultJsonText: legacyText,
  });
  const provenance = entrypointCopy(task?.model ?? "");
  const reportHref = `/api/v1/tasks/${id}/artifacts/report.md`;

  async function copyJson() {
    if (!legacyText) return;
    await navigator.clipboard.writeText(legacyText);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }

  return (
    <div className="mx-auto flex w-full max-w-[1240px] flex-col gap-4 px-4 py-5 md:px-6">
      <header className="flex flex-wrap items-center justify-between gap-3 text-sm text-muted">
        <div className="flex items-center gap-2">
          <Link href="/history" className="hover:text-text">
            Tasks
          </Link>
          <span className="text-faint">/</span>
          <span className="font-mono text-xs">{task ? displayTaskId(task.task_id) : shortId(id)}</span>
          <span className="text-faint">/</span>
          <span className="text-text">Result</span>
        </div>
        <div className="flex items-center gap-3 text-xs">
          <span>{nowLabel}</span>
          <button type="button" onClick={() => void load()} className="inline-flex items-center gap-1 hover:text-text" aria-label="Refresh">
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {taskError ? <div className="rounded-lg border border-red-500/40 bg-red-500/10 px-3 py-2 text-sm text-red-200">{taskError}</div> : null}

      <section className="rounded-xl border border-line bg-card px-4 py-4" data-testid="provenance">
        <div className="text-[11px] uppercase tracking-[0.14em] text-faint">Execution provenance</div>
        <div className="mt-3 grid gap-4 md:grid-cols-2 xl:grid-cols-4">
          <Fact label="Runtime task state" testId="task-state" value={task?.status ?? "—"} />
          <Fact label="Author conclusion" testId="author-conclusion" value={reportPhase === "loading" ? "…" : author.conclusion} />
          <Fact label="Author confidence tier" testId="author-tier" value={reportPhase === "loading" ? "…" : author.tier} />
          <Fact label="System verification verdict" testId="system-verdict" value={author.systemVerdict} />
        </div>
        <p className="mt-3 text-xs leading-5 text-muted">
          Task state is container lifecycle. Completed, stopped, and failed do not mean validation pass or fail.
          {reportPhase === "loading"
            ? " report.md is still loading, so the author line is not decided yet."
            : author.conclusion === "未提供"
              ? " No explicit leading “# … · HIGH|MED|LOW” line was recognized, so the conclusion and tier stay 未提供. They are not guessed from the report body, task state, or result.json."
              : " The conclusion and tier were taken only from an explicit leading “# … · HIGH|MED|LOW” line. That line is author text, not a system pass."}
        </p>
        <p className="mt-2 text-xs leading-5 text-muted" data-testid="entrypoint">
          <span className="text-text">{task ? provenance.title : "Entrypoint unknown until the task loads."}</span>{" "}
          {task ? provenance.detail : "The page does not infer the runtime from skill id or from report prose."}
        </p>
        {task?.failure_reason ? <p className="mt-2 text-xs text-red-200">Runtime failure note: {task.failure_reason}</p> : null}
      </section>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_300px]">
        <div className="flex min-w-0 flex-col gap-4">
          <section className="overflow-hidden rounded-xl border border-line bg-[#0b1220]" data-testid="report-panel">
            <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-3 py-2">
              <div className="inline-flex items-center gap-2 text-sm">
                <FileText className="h-4 w-4 text-muted" />
                report.md
                <span className="text-[11px] uppercase tracking-[0.12em] text-faint" data-testid="report-phase">
                  {reportPhase === "absent" ? "not generated" : reportPhase}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs">
                <button
                  type="button"
                  className="text-muted hover:text-text disabled:opacity-40"
                  disabled={reportPhase !== "present"}
                  onClick={() => setShowOriginal((value) => !value)}
                >
                  {showOriginal ? "Show rendered" : "Original text"}
                </button>
                {names.includes("report.md") ? (
                  <a className="inline-flex items-center gap-1 text-sky-300 hover:text-sky-200" href={reportHref}>
                    <Download className="h-3.5 w-3.5" />
                    Download
                  </a>
                ) : null}
              </div>
            </header>
            <ReportBody
              phase={reportPhase}
              text={reportText}
              error={reportError}
              showOriginal={showOriginal}
              taskId={id}
              artifactNames={names}
            />
            <p className="border-t border-line px-3 py-2 text-[11px] leading-5 text-faint">
              Rendered from this task&apos;s report.md only. result.json is not turned into a report. Links stay active only
              when they target a heading in this file or a filename on this task&apos;s artifact list. Evidence anchors such as
              (A1) are text: this API has no verified log-position index, so the page does not invent source jumps.
            </p>
          </section>

          <section className="overflow-hidden rounded-xl border border-line bg-[#0b1220]" data-testid="legacy-result">
            <header className="flex items-center justify-between border-b border-line px-3 py-2">
              <div className="inline-flex items-center gap-2 text-sm">
                <FileText className="h-4 w-4 text-muted" />
                Legacy result.json
                <span className="text-[11px] uppercase tracking-[0.12em] text-faint">{legacyPhase}</span>
              </div>
              <button type="button" onClick={() => void copyJson()} className="inline-flex items-center gap-1 text-xs text-muted hover:text-text" disabled={!legacyText}>
                <Copy className="h-3.5 w-3.5" />
                {copied ? "Copied" : "Copy JSON"}
              </button>
            </header>
            <p className="border-b border-line px-3 py-2 text-[11px] leading-5 text-faint">
              Kept for skills that only write result.json, and still shown when report.md is missing or unreadable. A
              status or match field inside this file is artifact data. It is not a verification PASS, including the V1
              stub&apos;s simulated success flag.
            </p>
            {legacyPhase === "present" && legacyText ? (
              <JsonView text={legacyText} boxedKey="artifacts" className="max-h-[480px] px-2 py-3" />
            ) : (
              <div className="px-4 py-10 text-center text-sm text-muted">
                {legacyPhase === "absent" ? "No result.json for this task." : null}
                {legacyPhase === "loading" ? "Loading result.json…" : null}
                {legacyPhase === "error" ? legacyError ?? "Could not load result.json." : null}
                <div className="mt-3">
                  <Link href={`/tasks/${id}`} className="text-sky-300">
                    Back to live execution
                  </Link>
                </div>
              </div>
            )}
          </section>
        </div>

        <div className="flex flex-col gap-4">
          <section className="rounded-xl border border-line bg-card p-3">
            <h2 className="text-sm font-semibold">Artifacts & Downloads</h2>
            <div className="mt-3 space-y-2">
              <a
                href={`/api/v1/tasks/${id}/bundle.zip`}
                className="flex items-center gap-3 rounded-lg border border-line bg-inset px-3 py-3 text-sm hover:border-[#35548a]"
              >
                <FolderArchive className="h-4 w-4 text-sky-300" />
                <span>
                  <span className="block">Download Artifacts</span>
                  <span className="text-[11px] text-faint">ZIP Bundle</span>
                </span>
              </a>
              <a
                href={`/api/v1/tasks/${id}/logs`}
                className="flex items-center gap-3 rounded-lg border border-line bg-inset px-3 py-3 text-sm hover:border-[#35548a]"
              >
                <Download className="h-4 w-4 text-sky-300" />
                <span>
                  <span className="block">Download Full Log</span>
                  <span className="text-[11px] text-faint">{task ? displayTaskId(task.task_id) : "task"}.log</span>
                </span>
              </a>
            </div>
            <ul className="mt-3 space-y-1 text-xs text-muted">
              {task?.artifacts.map((artifact) => (
                <li key={artifact.filename} className="flex items-center justify-between gap-2">
                  <a className="truncate text-sky-300 hover:text-sky-200" href={`/api/v1/tasks/${id}/artifacts/${encodeURIComponent(artifact.filename)}`}>
                    {artifact.filename}
                  </a>
                  <span className="text-faint">{formatBytes(artifact.size)}</span>
                </li>
              ))}
              {task && task.artifacts.length === 0 ? <li className="text-faint">No files yet.</li> : null}
            </ul>
          </section>

          <section className="rounded-xl border border-line bg-card p-3 text-sm">
            <h2 className="text-sm font-semibold">Session Summary</h2>
            <dl className="mt-3 space-y-2">
              <Row label="Environment" value="Long-lived container" />
              <Row label="Target" value={task ? `${task.skill} · ${task.model_display}` : "—"} />
              <Row label="Started At" value={formatUtc(task?.created_at)} />
              <Row label="Updated At" value={formatUtc(task?.updated_at)} />
              <Row label="Triggered By" value="Web console" />
              <Row label="Runner" value={task?.container_id || "—"} />
              <Row label="Executions" value={task ? String(task.execution_count) : "—"} />
              <Row label="Task state" value={task?.status ?? "—"} />
            </dl>
            <p className="mt-3 text-[11px] leading-4 text-faint">Skill id records the catalog choice. It does not identify stub versus ACP.</p>
            <Button asChild variant="outline" className="mt-4 w-full">
              <Link href={`/tasks/${id}`}>View Session Details →</Link>
            </Button>
          </section>
        </div>
      </div>
      <footer className="flex items-center justify-between text-[11px] text-faint">
        <span>All timestamps are UTC</span>
        <span>OTA Lab verification console</span>
      </footer>
    </div>
  );
}

function ReportBody({
  phase,
  text,
  error,
  showOriginal,
  taskId,
  artifactNames,
}: {
  phase: ReportPhase;
  text: string | null;
  error: string | null;
  showOriginal: boolean;
  taskId: string;
  artifactNames: readonly string[];
}) {
  if (phase === "loading") {
    return <div className="px-4 py-16 text-center text-sm text-muted">Loading report.md…</div>;
  }
  if (phase === "absent") {
    return (
      <div className="px-4 py-16 text-center text-sm text-muted" data-testid="report-absent">
        report.md was not generated for this task. That is not a pass or fail verdict.
        <div className="mt-2 text-xs text-faint">The legacy result.json panel stays available.</div>
      </div>
    );
  }
  if (phase === "error") {
    return (
      <div className="px-4 py-16 text-center text-sm text-red-200" data-testid="report-error">
        {error ?? "Could not load report.md."} This is a fetch error, not a “not generated” state and not a verdict.
        <div className="mt-2 text-xs text-muted">The legacy result.json panel stays available.</div>
      </div>
    );
  }
  if (!text) {
    return <div className="px-4 py-16 text-center text-sm text-muted">report.md was empty.</div>;
  }
  if (showOriginal) {
    return (
      <pre className="max-h-[760px] overflow-auto whitespace-pre-wrap px-4 py-4 font-mono text-[12.5px] leading-6 text-[#d5deea]" data-testid="report-original">
        {text}
      </pre>
    );
  }
  return <MarkdownView source={text} taskId={taskId} artifactNames={artifactNames} />;
}

function Fact({ label, value, testId }: { label: string; value: string; testId: string }) {
  return (
    <div>
      <div className="text-[11px] uppercase tracking-[0.12em] text-faint">{label}</div>
      <div className="mt-1 text-sm text-text" data-testid={testId}>
        {value}
      </div>
    </div>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-start justify-between gap-3">
      <dt className="text-faint">{label}</dt>
      <dd className="max-w-[180px] text-right text-xs text-[#d5deea]">{value}</dd>
    </div>
  );
}
