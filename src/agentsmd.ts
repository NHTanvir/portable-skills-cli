export const START = "<!-- portable-skills:start -->";
export const END = "<!-- portable-skills:end -->";

export interface Listed {
  name: string;
  description: string;
  path: string;
}

const eolOf = (text: string): string => (text.includes("\r\n") ? "\r\n" : "\n");

export function renderBlock(skills: Listed[]): string {
  const items = [...skills]
    .sort((a, b) => a.name.localeCompare(b.name))
    .map((s) => `- **${s.name}**: ${s.description || "(no description)"} (\`${s.path}\`)`);
  return [
    START,
    "## Skills",
    "",
    "Open a skill's SKILL.md when its description matches the task.",
    "",
    ...items,
    END,
  ].join("\n");
}

function range(text: string): [number, number] | undefined {
  const from = text.indexOf(START);
  if (from === -1) return undefined;
  const to = text.indexOf(END, from);
  return to === -1 ? undefined : [from, to + END.length];
}

export function upsertBlock(text: string, block: string): string {
  const eol = text === "" ? "\n" : eolOf(text);
  const body = block.replace(/\n/g, eol);
  const found = range(text);
  if (found) return text.slice(0, found[0]) + body + text.slice(found[1]);
  if (text.trim() === "") return `${body}${eol}`;
  return `${text.replace(/(\r?\n)*$/, "")}${eol}${eol}${body}${eol}`;
}

export function removeBlock(text: string): string {
  const found = range(text);
  if (!found) return text;
  const eol = eolOf(text);
  const before = text.slice(0, found[0]).replace(/(\r?\n){1,2}$/, "");
  const after = text.slice(found[1]).replace(/^(\r?\n)+/, "");
  if (!before && !after) return "";
  if (!before) return after;
  if (!after) return `${before}${eol}`;
  return `${before}${eol}${eol}${after}`;
}
