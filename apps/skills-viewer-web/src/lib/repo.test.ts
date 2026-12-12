import { describe, expect, it } from "vite-plus/test";
import { formatRepo, parseRepoInput } from "./repo.ts";

describe("formatRepo", () => {
  it.each([
    ["mattpocock/skills", "mattpocock/skills"],
    ["https://github.com/mattpocock/skills.git", "mattpocock/skills"],
    ["git@github.com:oneezy/tools.git", "oneezy/tools"],
    ["oneezy/tools@dev", "oneezy/tools@dev"],
    ["https://github.com/a/b/tree/main/plugins/x", "github.com/a/b/tree/main/plugins/x"],
    ["https://github.com/a/b/blob/main/skills/x/SKILL.md", "github.com/a/b/tree/main/skills/x/SKILL.md"],
  ])("%s → %s", (input, want) => {
    const r = parseRepoInput(input);
    expect(r).not.toBeNull();
    expect(formatRepo(r!)).toBe(want);
    expect(parseRepoInput(want)).toEqual(r!.refPath ? { ...r, refPath: r!.refPath } : r);
  });

  it.each(["", "skills", "https://gitlab.com/a/b", "a b/c", "../etc"])("rejects %j", (input) => {
    expect(parseRepoInput(input)).toBeNull();
  });
});
