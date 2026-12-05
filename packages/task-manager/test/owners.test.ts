import { expect, it } from "vite-plus/test";
import { FakeGitHub } from "./fixtures/github.js";
import { run } from "../../skills/skills/oneezy/oneezy-task-manager/scripts/main.ts";
import { formatRow, ownerStatus } from "../../skills/skills/oneezy/oneezy-task-manager/scripts/project.ts";

const repo = (name: string, extra: Record<string, unknown> = {}) => ({
  id: `R_${name}`,
  name,
  nameWithOwner: `acme/${name}`,
  isPrivate: true,
  isArchived: false,
  isFork: false,
  defaultBranchRef: { name: "main" },
  ...extra,
});

async function owner() {
  const api = new FakeGitHub();
  await run(
    { api, repo: api.repo, plan: false, log: () => {}, sleep: async () => {} },
    { command: "run", automation: false },
  );
  api.calls = [];
  const graphql = api.graphql.bind(api);
  api.graphql = async <T>(query: string, variables?: Record<string, unknown>): Promise<T> => {
    if (query.includes("repositoryOwner("))
      return {
        repositoryOwner: {
          __typename: "User",
          id: "U_1",
          login: "acme",
          repositories: {
            nodes: [repo("gadgets"), repo("old", { isArchived: true }), repo("widgets")],
            pageInfo: { hasNextPage: false, endCursor: null },
          },
        },
      } as T;
    if (query.includes("projectsV2(first:") && variables?.name !== "widgets")
      return { repository: { projectsV2: { nodes: [], pageInfo: { hasNextPage: false } } } } as T;
    return graphql(query, variables);
  };
  return api;
}

it("reads every repository an owner owns, one state each, without writing", async () => {
  const api = await owner();
  const rows = await ownerStatus(api, "acme");
  expect(rows.map((r) => [r.repo, r.state])).toEqual([
    ["acme/gadgets", "no project"],
    ["acme/widgets", "ok"],
  ]);
  expect(api.calls.some((c) => (c.kind === "rest" ? c.method !== "GET" : !c.query?.trim().startsWith("query")))).toBe(
    false,
  );
  expect(formatRow(rows[1])).toMatch(/^ {2}acme\/widgets +ok +https:\/\/github\.com\/users\/acme\/projects\/1$/);
});

it("shows archived repositories and forks only when asked", async () => {
  const api = await owner();
  const rows = await ownerStatus(api, "acme", true);
  const old = rows.find((r) => r.repo === "acme/old")!;
  expect(old).toMatchObject({ state: "no project", hidden: true });
  expect(formatRow(old)).toMatch(/no project +archived or fork$/);
});

it("summarises drift as its first four reasons and a count", () => {
  const drift = ["view Board", "view Roadmap", "label bug", "label phase", "workflow Item closed off", "visibility"];
  expect(formatRow({ repo: "acme/x", state: "drifted", drift, hidden: false })).toMatch(
    /drifted +view Board, view Roadmap, label bug, label phase, \+2$/,
  );
  expect(
    formatRow({ repo: "acme/x", state: "needs clicks", drift: [], url: "https://github.com/p", hidden: false }),
  ).toMatch(/needs clicks https:\/\/github\.com\/p\/workflows$/);
});
