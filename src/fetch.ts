import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative, resolve } from "node:path";
import { readFrontmatter } from "./frontmatter.js";

/** Runs a program with an argument list. Never goes through a shell. */
export type Exec = (file: string, args: string[]) => string;

export const defaultExec: Exec = (file, args) =>
  execFileSync(file, args, { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

export interface Resolved {
  root: string;
  source: string;
  commit: string;
  cleanup: () => void;
}

export interface FoundSkill {
  name: string;
  dir: string;
  /** Path of the skill folder inside the source, "" when the source itself is the skill. */
  path: string;
  description: string;
}

const SHORTHAND = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const URL_LIKE = /^(https?:\/\/|ssh:\/\/|file:\/\/|git@)/;
const SKIP = new Set([".git", "node_modules"]);
const MAX_DEPTH = 4;

export function resolveSource(
  spec: string,
  exec: Exec = defaultExec,
  tmpBase = tmpdir(),
): Resolved {
  if (spec.startsWith("-")) throw new Error(`'${spec}' is not a source`);
  if (existsSync(spec) && statSync(spec).isDirectory()) {
    const root = resolve(spec);
    return { root, source: root, commit: "local", cleanup: () => {} };
  }
  let url: string;
  if (SHORTHAND.test(spec)) url = `https://github.com/${spec}.git`;
  else if (URL_LIKE.test(spec)) url = spec;
  else throw new Error(`'${spec}' is not a folder, a git URL or owner/repo`);
  const temp = mkdtempSync(join(tmpBase, "psc-"));
  const root = join(temp, "repo");
  try {
    exec("git", ["clone", "--depth", "1", "--quiet", "--", url, root]);
    const commit = exec("git", ["-C", root, "rev-parse", "HEAD"]).trim();
    return {
      root,
      source: url,
      commit,
      cleanup: () => rmSync(temp, { recursive: true, force: true }),
    };
  } catch (error) {
    rmSync(temp, { recursive: true, force: true });
    throw new Error(`could not clone ${url}: ${(error as Error).message.split("\n")[0]}`);
  }
}

function describe(dir: string, fallback: string): { name: string; description: string } {
  const meta = readFrontmatter(readFileSync(join(dir, "SKILL.md"), "utf8"));
  return { name: meta.name ?? fallback, description: meta.description ?? "" };
}

/** Folders that contain a SKILL.md, found up to four levels down. A skill folder is not searched further. */
export function findSkills(root: string, rootName = basename(root)): FoundSkill[] {
  const found: FoundSkill[] = [];
  const visit = (dir: string, depth: number): void => {
    if (existsSync(join(dir, "SKILL.md"))) {
      const fallback = dir === root ? rootName : basename(dir);
      found.push({
        ...describe(dir, fallback),
        dir,
        path: relative(root, dir).split("\\").join("/"),
      });
      return;
    }
    if (depth >= MAX_DEPTH) return;
    for (const entry of readdirSync(dir).sort()) {
      const child = join(dir, entry);
      if (!SKIP.has(entry) && statSync(child).isDirectory()) visit(child, depth + 1);
    }
  };
  visit(root, 0);
  return found;
}
