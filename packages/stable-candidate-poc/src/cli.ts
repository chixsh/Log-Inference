import { readFileSync, writeFileSync } from "node:fs";
import { GenerateCandidates } from "./pipeline.js";
import type { BundleFile, ExplicitScope, LogicalBudget, RunConfig } from "./types.js";
import { sha256Hex } from "./canonical.js";

interface Args {
  bundles: { path: string; sha256?: string }[];
  out?: string;
  scope?: ExplicitScope;
  config?: RunConfig;
  budget?: LogicalBudget;
}

function main(): void {
  const args = parseArgs(process.argv.slice(2));
  if (args.bundles.length === 0) {
    process.stderr.write("usage: generate --bundle <file> [--sha256 <hex>] [--out <file>] [--scope <json>] [--config <json>] [--budget <n>] [--no-envelope]\n");
    process.exit(3);
  }
  const files: BundleFile[] = args.bundles.map((item) => {
    const bytes = readFileSync(item.path);
    const actual = sha256Hex(bytes);
    if (item.sha256 && item.sha256 !== actual) {
      process.stderr.write(`sha256_mismatch:${item.path}\n`);
      process.exit(3);
    }
    return { name: item.path.split(/[\\/]/u).pop() ?? item.path, bytes };
  });
  const result = GenerateCandidates({ files, config: args.config }, args.scope, args.budget);
  const body = JSON.stringify(result.status === "err" ? { status: result.status, errors: result.errors } : { status: result.status, errors: result.errors, semantic: result.semantic, run: result.run }, null, 2);
  if (looksSensitive(body)) {
    process.stderr.write("projection_withheld_sensitive_pattern\n");
    process.exit(3);
  }
  if (args.out) writeFileSync(args.out, body);
  else process.stdout.write(body + "\n");
  process.exit(result.status === "ok" ? 0 : result.status === "incomplete" ? 2 : 3);
}

function parseArgs(argv: string[]): Args {
  const bundles: Args["bundles"] = [];
  let out: string | undefined;
  let scope: ExplicitScope | undefined;
  let config: RunConfig | undefined;
  let maxExpansions: number | undefined;
  let allowLosslessEnvelope = true;
  for (let i = 0; i < argv.length; i += 1) {
    const flag = argv[i];
    const next = argv[i + 1];
    if (flag === "--bundle" && next) {
      bundles.push({ path: next });
      i += 1;
    } else if (flag === "--sha256" && next) {
      const last = bundles.at(-1);
      if (!last) throw new Error("sha256 before bundle");
      last.sha256 = next;
      i += 1;
    } else if (flag === "--out" && next) {
      out = next;
      i += 1;
    } else if (flag === "--scope" && next) {
      scope = JSON.parse(next) as ExplicitScope;
      i += 1;
    } else if (flag === "--config" && next) {
      config = JSON.parse(next) as RunConfig;
      i += 1;
    } else if (flag === "--budget" && next) {
      maxExpansions = Number(next);
      i += 1;
    } else if (flag === "--no-envelope") {
      allowLosslessEnvelope = false;
    } else {
      throw new Error(`unknown_arg:${flag}`);
    }
  }
  return {
    bundles,
    out,
    scope,
    config,
    budget: maxExpansions === undefined ? undefined : { maxExpansions, allowLosslessEnvelope },
  };
}

function looksSensitive(body: string): boolean {
  return /-----BEGIN |PRIVATE KEY|"vin"|OTA_LAB_VIN|password|secret/iu.test(body);
}

main();
