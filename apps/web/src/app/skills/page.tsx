"use client";

import { useEffect, useState } from "react";
import type { Catalog } from "@vtask/shared";
import { api } from "@/lib/api";

export default function SkillsPage() {
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<Catalog>("/api/v1/catalog")
      .then(setCatalog)
      .catch((err: unknown) => setError(err instanceof Error ? err.message : "Could not load skills"));
  }, []);

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 md:px-6">
      <h1 className="text-2xl font-semibold tracking-tight">Skills</h1>
      <p className="mt-2 text-sm leading-6 text-muted">
        A skill is chosen when the task is created and loaded by the agent inside the container. Editing skill
        bodies is out of scope for this console. The names below are the ones the V1 agent stub accepts.
      </p>
      {error ? <div className="mt-4 text-sm text-red-200">{error}</div> : null}
      <ul className="mt-6 space-y-3">
        {(catalog?.skills ?? []).map((skill) => (
          <li key={skill.id} className="rounded-xl border border-line bg-card px-4 py-3">
            <div className="font-mono text-sm text-sky-200">{skill.label}</div>
            <p className="mt-1 text-sm text-muted">{skill.summary}</p>
          </li>
        ))}
        {!catalog && !error ? <li className="text-sm text-muted">Loading skills…</li> : null}
      </ul>
    </div>
  );
}
