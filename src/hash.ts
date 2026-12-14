import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function walk(dir: string, prefix = ""): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir).sort()) {
    const full = join(dir, entry);
    const relative = prefix ? `${prefix}/${entry}` : entry;
    if (statSync(full).isDirectory()) out.push(...walk(full, relative));
    else out.push(relative);
  }
  return out;
}

/** sha256 over the sorted relative paths and file bytes of a folder, as "sha256-<base64>". */
export function hashDir(dir: string): string {
  const hash = createHash("sha256");
  for (const relative of walk(dir)) {
    hash.update(`${relative}\0`);
    hash.update(readFileSync(join(dir, relative)));
    hash.update("\0");
  }
  return `sha256-${hash.digest("base64")}`;
}
