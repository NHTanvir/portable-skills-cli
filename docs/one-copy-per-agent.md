# Do I need one copy of a skill per agent?

No. Several agents (Codex, Cursor, Gemini CLI, OpenCode) read the shared `.agents/skills` folder, so one copy serves all of them. Agents with their own folder, such as Claude Code, get a link to that copy instead of a second one.

One copy means one place to update and one place to review. `portable-skills-cli status` tells you if the shared copy was edited or a link broke.
