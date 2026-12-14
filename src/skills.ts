import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readlinkSync,
  rmSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { basename, dirname, join } from "node:path";
import { AGENTS, type AgentInfo, agentIds, type Scope } from "./agents.js";
import { removeBlock, renderBlock, upsertBlock } from "./agentsmd.js";
import { type Exec, type FoundSkill, findSkills, resolveSource } from "./fetch.js";
import { readFrontmatter } from "./frontmatter.js";
import { hashDir } from "./hash.js";
import { type LinkKind, linkDir, type SymlinkFn } from "./link.js";
import {
  baseFor,
  type Entry,
  fromStored,
  type Roots,
  readReceipt,
  toStored,
  writeReceipt,
} from "./receipt.js";

export interface Ctx extends Roots {
  platform: NodeJS.Platform;
  exec: Exec;
  symlink?: SymlinkFn;
}

export interface AddOptions {
  source: string;
  scope: Scope;
  skills: string[];
  agents?: string[];
  force: boolean;
}

export interface AddResult {
  name: string;
  created: string[];
  kinds: Record<string, LinkKind>;
}

const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

const exists = (path: string): boolean => {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
};

export function linkTargets(ctx: Ctx, scope: Scope, wanted?: string[]): AgentInfo[] {
  if (wanted) {
    const unknown = wanted.filter((id) => !agentIds().includes(id));
    if (unknown.length) throw new Error(`unknown agent: ${unknown.join(", ")} (see: agents)`);
  }
  const base = baseFor(ctx, scope);
  return AGENTS.filter((agent) => {
    const location = agent[scope];
    if (location.dir === null || location.native) return false;
    if (wanted) return wanted.includes(agent.id);
    return existsSync(dirname(join(base, location.dir)));
  });
}

function select(found: FoundSkill[], requested: string[]): FoundSkill[] {
  if (found.length === 0) throw new Error("no SKILL.md found in the source");
  if (requested.length === 0) {
    if (found.length > 1) {
      const names = found.map((s) => s.name).join(", ");
      throw new Error(
        `the source holds ${found.length} skills (${names}); choose with --skill <name>`,
      );
    }
    return found;
  }
  return requested.map((name) => {
    const hit = found.find((s) => s.name === name || basename(s.dir) === name);
    if (!hit)
      throw new Error(`no skill named '${name}'; found: ${found.map((s) => s.name).join(", ")}`);
    return hit;
  });
}

function removeCreated(paths: string[]): string[] {
  const removed: string[] = [];
  for (const path of [...paths].reverse()) {
    if (!exists(path)) continue;
    if (lstatSync(path).isSymbolicLink()) unlinkSync(path);
    else rmSync(path, { recursive: true, force: true });
    removed.push(path);
  }
  return removed;
}

export function add(ctx: Ctx, options: AddOptions): AddResult[] {
  const { scope } = options;
  const resolved = resolveSource(options.source, ctx.exec);
  try {
    const rootName = basename(options.source.replace(/\.git$/, "")) || "skill";
    const chosen = select(findSkills(resolved.root, rootName), options.skills);
    const receipt = readReceipt(ctx, scope);
    const base = baseFor(ctx, scope);
    const targets = linkTargets(ctx, scope, options.agents);
    const plans = chosen.map((skill) => {
      if (!SAFE_NAME.test(skill.name) || skill.name.includes("..")) {
        throw new Error(`unsafe skill name '${skill.name}'`);
      }
      const canonical = join(base, ".agents", "skills", skill.name);
      const links = targets.flatMap((agent) => {
        const dir = agent[scope].dir;
        return dir === null ? [] : [{ agent: agent.id, path: join(base, dir, skill.name) }];
      });
      const managed = new Set(
        (receipt.skills[skill.name]?.created ?? []).map((p) => fromStored(p, ctx, scope)),
      );
      for (const path of [canonical, ...links.map((l) => l.path)]) {
        if (exists(path) && !managed.has(path) && !options.force) {
          throw new Error(
            `${path} already exists and was not installed by this tool (use --force to replace it)`,
          );
        }
      }
      return { skill, canonical, links, old: [...managed] };
    });
    const results: AddResult[] = [];
    for (const plan of plans) {
      removeCreated(plan.old);
      if (options.force) removeCreated([plan.canonical, ...plan.links.map((l) => l.path)]);
      mkdirSync(dirname(plan.canonical), { recursive: true });
      cpSync(plan.skill.dir, plan.canonical, {
        recursive: true,
        filter: (src) => basename(src) !== ".git",
      });
      const kinds: Record<string, LinkKind> = {};
      for (const link of plan.links) {
        kinds[link.agent] = linkDir(plan.canonical, link.path, ctx.platform, ctx.symlink);
      }
      const created = [plan.canonical, ...plan.links.map((l) => l.path)];
      const entry: Entry = {
        source: resolved.source,
        path: plan.skill.path,
        commit: resolved.commit,
        sha256: hashDir(plan.canonical),
        scope,
        created: created.map((p) => toStored(p, ctx, scope)),
      };
      receipt.skills[plan.skill.name] = entry;
      results.push({ name: plan.skill.name, created, kinds });
    }
    writeReceipt(ctx, scope, receipt);
    return results;
  } finally {
    resolved.cleanup();
  }
}

export function remove(ctx: Ctx, name: string, scope?: Scope): { scope: Scope; removed: string[] } {
  const scopes: Scope[] = scope ? [scope] : ["project", "user"];
  for (const candidate of scopes) {
    const receipt = readReceipt(ctx, candidate);
    const entry = receipt.skills[name];
    if (!entry) continue;
    const removed = removeCreated(entry.created.map((p) => fromStored(p, ctx, candidate)));
    delete receipt.skills[name];
    writeReceipt(ctx, candidate, receipt);
    return { scope: candidate, removed };
  }
  throw new Error(`'${name}' was not installed by this tool`);
}

export interface Row {
  name: string;
  scope: Scope;
  entry: Entry;
}

export function list(ctx: Ctx): Row[] {
  const rows: Row[] = [];
  for (const scope of ["project", "user"] as Scope[]) {
    for (const [name, entry] of Object.entries(readReceipt(ctx, scope).skills))
      rows.push({ name, scope, entry });
  }
  return rows;
}

export interface Issue {
  name: string;
  scope: Scope;
  problem: string;
}

export function status(ctx: Ctx): Issue[] {
  const issues: Issue[] = [];
  for (const { name, scope, entry } of list(ctx)) {
    const [canonical, ...rest] = entry.created.map((p) => fromStored(p, ctx, scope));
    const flag = (problem: string): void => void issues.push({ name, scope, problem });
    if (!canonical || !exists(canonical)) {
      flag("shared copy is missing");
      continue;
    }
    if (hashDir(canonical) !== entry.sha256) flag("shared copy changed since install (drift)");
    for (const path of rest) {
      if (!exists(path)) {
        flag(`link missing: ${path}`);
        continue;
      }
      if (lstatSync(path).isSymbolicLink()) {
        try {
          statSync(path);
        } catch {
          flag(`broken link: ${path} -> ${readlinkSync(path)}`);
        }
      } else if (hashDir(path) !== entry.sha256) {
        flag(`copy differs from the shared copy: ${path}`);
      }
    }
  }
  return issues;
}

export function exportAgentsMd(
  ctx: Ctx,
  scope: Scope,
): { path: string; action: "written" | "removed" | "unchanged" } {
  const receipt = readReceipt(ctx, scope);
  const base = baseFor(ctx, scope);
  const listed = Object.keys(receipt.skills).map((name) => {
    const file = join(base, ".agents", "skills", name, "SKILL.md");
    const meta = existsSync(file) ? readFrontmatter(readFileSync(file, "utf8")) : {};
    const shown =
      scope === "user" ? `~/.agents/skills/${name}/SKILL.md` : `.agents/skills/${name}/SKILL.md`;
    return { name, description: meta.description ?? "", path: shown };
  });
  const path = join(ctx.cwd, "AGENTS.md");
  const current = existsSync(path) ? readFileSync(path, "utf8") : "";
  const next = listed.length ? upsertBlock(current, renderBlock(listed)) : removeBlock(current);
  if (next === current) return { path, action: "unchanged" };
  if (next === "" && existsSync(path)) {
    rmSync(path);
    return { path, action: "removed" };
  }
  writeFileSync(path, next);
  return { path, action: listed.length ? "written" : "removed" };
}
