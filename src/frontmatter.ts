export interface Frontmatter {
  name?: string;
  description?: string;
}

function unquote(value: string): string {
  if (value.startsWith('"') && value.endsWith('"') && value.length >= 2) {
    return value
      .slice(1, -1)
      .replace(/\\(["\\nt])/g, (_, c: string) => (c === "n" ? "\n" : c === "t" ? "\t" : c));
  }
  if (value.startsWith("'") && value.endsWith("'") && value.length >= 2) {
    return value.slice(1, -1).replace(/''/g, "'");
  }
  return value;
}

function readValue(lines: string[], start: number, rest: string): [string, number] {
  const head = rest.trim();
  let next = start + 1;
  const continuation: string[] = [];
  while (next < lines.length && /^[ \t]+\S/.test(lines[next] ?? "")) {
    continuation.push((lines[next] ?? "").trim());
    next++;
  }
  if (/^[>|][+-]?$/.test(head)) {
    const folded = head.startsWith(">");
    return [continuation.join(folded ? " " : "\n"), next];
  }
  const quote = head[0];
  if ((quote === '"' || quote === "'") && !(head.length > 1 && head.endsWith(quote))) {
    return [unquote(`${head} ${continuation.join(" ")}`.trim()), next];
  }
  return [unquote([head, ...continuation].join(" ").trim()), next];
}

/** Reads name and description from SKILL.md frontmatter: plain, quoted and folded values. */
export function readFrontmatter(text: string): Frontmatter {
  const match = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text);
  if (!match) return {};
  const lines = (match[1] ?? "").split(/\r?\n/);
  const result: Frontmatter = {};
  let i = 0;
  while (i < lines.length) {
    const line = lines[i] ?? "";
    const key = /^(name|description):(.*)$/.exec(line);
    if (key?.[1]) {
      const [value, next] = readValue(lines, i, key[2] ?? "");
      if (value) result[key[1] as "name" | "description"] = value;
      i = next;
    } else {
      i++;
    }
  }
  return result;
}
