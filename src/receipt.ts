import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import type { Scope } from "./agents.js";

export interface Entry {
  source: string;
  path: string;
  commit: string;
  sha256: string;
  scope: Scope;
  /** Everything this tool created for the skill: the shared copy first, then links. */
  created: string[];
}

export interface Receipt {
  version: 1;
  skills: Record<string, Entry>;
}

export interface Roots {
  home: string;
  cwd: string;
}

export const baseFor = (roots: Roots, scope: Scope): string =>
  scope === "user" ? roots.home : roots.cwd;

export const receiptPath = (roots: Roots, scope: Scope): string =>
  join(baseFor(roots, scope), ".agents", ".portable-skills.json");

export function readReceipt(roots: Roots, scope: Scope): Receipt {
  const path = receiptPath(roots, scope);
  if (!existsSync(path)) return { version: 1, skills: {} };
  return JSON.parse(readFileSync(path, "utf8")) as Receipt;
}

export function writeReceipt(roots: Roots, scope: Scope, receipt: Receipt): void {
  const path = receiptPath(roots, scope);
  mkdirSync(dirname(path), { recursive: true });
  const skills = Object.fromEntries(
    Object.entries(receipt.skills).sort(([a], [b]) => a.localeCompare(b)),
  );
  writeFileSync(path, `${JSON.stringify({ version: 1, skills }, null, 2)}\n`);
}

/** Store paths relative to the base folder, written as ~/... for user scope. */
export function toStored(absolute: string, roots: Roots, scope: Scope): string {
  const rel = relative(baseFor(roots, scope), absolute).split("\\").join("/");
  return scope === "user" ? `~/${rel}` : rel;
}

export function fromStored(stored: string, roots: Roots, scope: Scope): string {
  const rel = scope === "user" ? stored.replace(/^~\//, "") : stored;
  return resolve(baseFor(roots, scope), rel);
}
