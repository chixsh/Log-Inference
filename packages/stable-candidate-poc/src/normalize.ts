import { sha256Hex } from "./canonical.js";
import type { BundleFile, TextRecord } from "./types.js";

const HEAD =
  /^(\d+)\s+(\d{4}\/\d{2}\/\d{2})\s+(\d{2}:\d{2}:\d{2}\.\d+)\s+(\d+(?:\.\d+)?)\s+(\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\d+)\s+(\S+)\s+(\S+)\s+(\S+)\s+(\d+)\s?(.*)$/;

export interface ParseOutput {
  records: TextRecord[];
  unparsed: { ordinal: number; digest: string }[];
  continuationLines: number;
  duplicateDltIndex: number;
}

export function isBinaryDlt(bytes: Buffer): boolean {
  return bytes.length >= 4 && bytes.subarray(0, 4).equals(Buffer.from([0x44, 0x4c, 0x54, 0x01]));
}

export function parseTextExport(file: BundleFile): ParseOutput {
  const sourceDigest = sha256Hex(file.bytes);
  const text = file.bytes.toString("utf8");
  const lines = text.split(/\r?\n/);
  const records: TextRecord[] = [];
  const unparsed: { ordinal: number; digest: string }[] = [];
  let continuationLines = 0;
  let current: TextRecord | null = null;
  const seenIndex = new Set<string>();
  let duplicateDltIndex = 0;
  let ordinal = 0;

  const flush = () => {
    if (!current) return;
    records.push(current);
    current = null;
  };

  for (const line of lines) {
    if (line.length === 0 && !current) continue;
    const match = HEAD.exec(line);
    if (!match) {
      if (current && line.length > 0) {
        current.payload += `\n${line}`;
        current.continuationLines += 1;
        continuationLines += 1;
        if (line.includes("<<Message truncated, too long>>")) current.truncated = true;
      } else if (line.length > 0) {
        unparsed.push({ ordinal, digest: sha256Hex(`${sourceDigest}:${ordinal}:${line.length}`) });
        ordinal += 1;
      }
      continue;
    }
    flush();
    const dltIndex = match[1] ?? "";
    if (seenIndex.has(dltIndex)) duplicateDltIndex += 1;
    seenIndex.add(dltIndex);
    const payload = match[14] ?? "";
    current = {
      occurrence: `${sourceDigest.slice(0, 16)}:${ordinal}`,
      sourceDigest,
      sourceRank: 0,
      sourceName: file.name,
      ordinal,
      dltIndex,
      wall: `${match[2]} ${match[3]}`,
      uptime: Number(match[4]),
      ecu: match[6] ?? "",
      apid: match[7] ?? "",
      ctid: match[8] ?? "",
      pid: match[9] ?? "",
      payload,
      continuationLines: 0,
      truncated: payload.includes("<<Message truncated, too long>>"),
      deviceEpoch: 0,
      processEpoch: "",
    };
    ordinal += 1;
  }
  flush();
  annotateEpochs(records);
  return { records, unparsed, continuationLines, duplicateDltIndex };
}

function annotateEpochs(records: TextRecord[]): void {
  const groups = new Map<string, TextRecord[]>();
  for (const record of records) {
    const key = `${record.sourceDigest}|${record.ecu}`;
    const list = groups.get(key);
    if (list) list.push(record);
    else groups.set(key, [record]);
  }
  for (const list of groups.values()) {
    let device = 0;
    let lastUptime: number | null = null;
    for (const record of list) {
      if (lastUptime !== null && record.uptime + 1e-9 < lastUptime) device += 1;
      record.deviceEpoch = device;
      record.processEpoch = `${device}:${record.pid}`;
      lastUptime = record.uptime;
    }
  }
}

export function normTarget(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const match = raw.trim().match(/^0x([0-9a-fA-F]+)$/i);
  if (!match?.[1] || match[1].length > 8) return undefined;
  const hex = match[1].toLowerCase();
  return `0x${hex.length <= 4 ? hex.padStart(4, "0") : hex}`;
}

export function normNodeAddress(raw: string | undefined): string | undefined {
  if (!raw) return undefined;
  const text = raw.trim();
  if (/^0x/iu.test(text)) return normTarget(text);
  if (!/^\d+$/u.test(text)) return undefined;
  const value = Number(text);
  if (!Number.isInteger(value) || value < 0 || value > 0xffff) return undefined;
  return `0x${value.toString(16).padStart(4, "0")}`;
}

export function inWindow(wall: string, window: { start: string; end: string } | undefined): boolean {
  if (!window) return true;
  return wall >= window.start && wall <= window.end;
}
