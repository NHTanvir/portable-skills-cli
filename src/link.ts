import { cpSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
import { dirname } from "node:path";

export type LinkKind = "symlink" | "junction" | "copy";
export type SymlinkFn = (target: string, path: string, type: "dir" | "junction") => void;

/** Link `path` to `target`. A directory junction on Windows (no admin needed), a copy if linking fails. */
export function linkDir(
  target: string,
  path: string,
  platform: NodeJS.Platform = process.platform,
  symlink: SymlinkFn = symlinkSync,
): LinkKind {
  mkdirSync(dirname(path), { recursive: true });
  const type = platform === "win32" ? "junction" : "dir";
  try {
    symlink(target, path, type);
    return type === "junction" ? "junction" : "symlink";
  } catch {
    rmSync(path, { recursive: true, force: true });
    cpSync(target, path, { recursive: true });
    return "copy";
  }
}
