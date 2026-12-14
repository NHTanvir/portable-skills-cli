import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { defaultIo, type Io } from "../src/run.js";
import type { Ctx } from "../src/skills.js";

export const tmp = (): string => mkdtempSync(join(tmpdir(), "psc-test-"));

export function put(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}

export const skillText = (name: string, description = "Does a thing."): string =>
  `---\nname: ${name}\ndescription: ${description}\n---\n# ${name}\n`;

export function makeSkill(dir: string, name: string, extra: Record<string, string> = {}): string {
  const folder = join(dir, name);
  put(join(folder, "SKILL.md"), skillText(name));
  for (const [file, text] of Object.entries(extra)) put(join(folder, file), text);
  return folder;
}

export function sandbox(overrides: Partial<Ctx> = {}): {
  ctx: Ctx;
  home: string;
  cwd: string;
  src: string;
} {
  const root = tmp();
  const home = join(root, "home");
  const cwd = join(root, "project");
  const src = join(root, "src");
  for (const dir of [home, cwd, src]) mkdirSync(dir, { recursive: true });
  const ctx: Ctx = { ...defaultIo().ctx, home, cwd, ...overrides };
  return { ctx, home, cwd, src };
}

export function io(ctx: Ctx): { io: Io; out: string[]; err: string[] } {
  const out: string[] = [];
  const err: string[] = [];
  return { io: { out: (t) => out.push(t), err: (t) => err.push(t), ctx }, out, err };
}

export const read = (path: string): string => readFileSync(path, "utf8");
export const exists = (path: string): boolean => existsSync(path);

export function gitRepo(dir: string, files: Record<string, string>): string {
  mkdirSync(dir, { recursive: true });
  for (const [file, text] of Object.entries(files)) put(join(dir, file), text);
  const git = (...args: string[]): string =>
    execFileSync(
      "git",
      ["-C", dir, "-c", "user.name=t", "-c", "user.email=t@example.com", ...args],
      {
        encoding: "utf8",
      },
    );
  git("init", "-q");
  git("add", ".");
  git("commit", "-q", "-m", "init");
  return git("rev-parse", "HEAD").trim();
}
