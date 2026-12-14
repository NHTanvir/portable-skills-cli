# Why does my agent show a skill twice?

The agent finds the same skill in two folders it reads. For example, Cursor reads `.agents/skills` and also `.claude/skills`, so a skill installed in both can appear twice.

Run `npx portable-skills-cli list` to see what was installed and where, then remove a link you do not need. Check `status` afterwards. If you named an agent with `--agents` that already reads the shared folder, nothing extra is created.
