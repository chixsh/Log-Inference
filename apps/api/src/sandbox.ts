import fs from "node:fs";
import path from "node:path";
import { HttpError } from "./http-error.js";

const SAFE_FILENAME = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export function assertSafeFilename(filename: string): string {
  if (
    !SAFE_FILENAME.test(filename) ||
    filename.includes("..") ||
    filename === "manifest.json" ||
    filename.startsWith(".")
  ) {
    throw new HttpError(400, "bad_request", "Import filename must be a single safe path segment");
  }
  return filename;
}

/**
 * Canonicalize `candidate` and require it to stay inside `workdir`.
 * Rejects `..`, NUL, and symlinks whose target leaves the workdir.
 */
export function realpathInside(workdir: string, candidate: string, kind: "file" | "any" = "any"): string {
  if (typeof candidate !== "string" || candidate.length === 0 || candidate.includes("\0")) {
    throw new HttpError(400, "bad_request", "Import path is outside the task workdir");
  }
  if (candidate.split(/[\\/]/).includes("..")) {
    throw new HttpError(400, "bad_request", "Import path is outside the task workdir");
  }
  const root = fs.realpathSync(workdir);
  const resolved = path.resolve(candidate);
  let real: string;
  if (fs.existsSync(resolved)) {
    real = fs.realpathSync(resolved);
  } else {
    const parent = fs.realpathSync(path.dirname(resolved));
    real = path.join(parent, path.basename(resolved));
  }
  const prefix = root.endsWith(path.sep) ? root : `${root}${path.sep}`;
  if (real !== root && !real.startsWith(prefix)) {
    throw new HttpError(400, "bad_request", "Import path is outside the task workdir");
  }
  if (kind === "file" && (!fs.existsSync(real) || !fs.statSync(real).isFile())) {
    throw new HttpError(400, "bad_request", "Import path is not a file");
  }
  return real;
}
