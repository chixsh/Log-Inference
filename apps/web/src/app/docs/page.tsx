import Image from "next/image";

export default function DocsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-8 md:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">How a task runs</h1>
      <p className="mt-2 max-w-2xl text-sm leading-6 text-muted">
        The console replaces a long CLI prompt. You describe the bug, pick a skill and a model, and the orchestrator
        keeps one container alive for that task chain.
      </p>
      <ol className="mt-6 grid gap-3 md:grid-cols-4">
        {[
          ["Create", "The model provider writes config once and the container starts."],
          ["Keep alive", "The agent process, session memory, and workdir stay up."],
          ["Reuse", "继续执行 sends the next prompt on the same stdin channel."],
          ["Destroy", "Stop, or the idle timeout, collects artifacts and tears the container down."],
        ].map(([title, body]) => (
          <li key={title} className="rounded-xl border border-line bg-card p-3">
            <div className="text-sm font-semibold">{title}</div>
            <p className="mt-1 text-xs leading-5 text-muted">{body}</p>
          </li>
        ))}
      </ol>
      <figure className="mt-6 overflow-hidden rounded-xl border border-line bg-card">
        <Image
          src="/prototypes/04-system-architecture.jpg"
          alt="Lifecycle diagram: model config is injected once, and the orchestrator keeps an ACP channel to the agent."
          width={1400}
          height={780}
          className="h-auto w-full"
          unoptimized
        />
        <figcaption className="px-4 py-3 text-xs text-faint">
          Creation-time config injection is a dashed arrow. Commands and results stay on the ACP channel.
        </figcaption>
      </figure>
    </div>
  );
}
