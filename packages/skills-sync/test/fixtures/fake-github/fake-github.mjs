// A stand-in for api.github.com, started in-process by a test and named to the CLI through SKILLS_SYNC_GITHUB_API.
// It serves the REST calls `branches` makes (a repository's branches, pull requests, a compare, git refs read, made
// and deleted, the token's repositories) from repositories whose branch and pull request state a test writes as a
// small object. Every request is recorded (method, path, the headers that matter, the JSON body of a write) so a test
// can say "--plan wrote nothing". Lists page like GitHub's do (per_page, page, a Link header), so the paging is
// exercised too.
import { createHash } from "node:crypto";
import http from "node:http";

const sha256 = (bytes) => createHash("sha256").update(bytes).digest("hex");

/** A 40-character commit sha a test can read: the seed repeated. */
export const sha = (seed) => seed.repeat(40).slice(0, 40);

const readBody = (req) =>
  new Promise((resolve) => {
    const chunks = [];
    req.on("data", (c) => chunks.push(c));
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
  });

/**
 * Start the server on a free local port. `fixture.token`, when set, is the only bearer token accepted;
 * `fixture.failures[<path>]`, a status every request for that path (without its query) is answered with.
 *
 * `fixture.repos["owner/name"]` is a repository `branches` works on: { branches: { <name>: { sha, protected?, ahead?,
 * movedTo? } }, pulls: [{ number, head, base?, state, merged?, sha? }], tags: { "archive/<name>": sha }, writable?,
 * archived?, defaultBranch? }. `ahead` is what compare dev...<name> answers as ahead_by (default: 0 when the sha is
 * dev's, else 1); `movedTo` is the sha a single-ref read answers while the listing still says `sha` (a push between
 * the two); a pull's `base` defaults to dev and its `sha` to the head branch's; `writable: false` answers 403 to every
 * write; `defaultBranch` defaults to main. The server is live: a test writes `fixture.repos` before a run and reads it
 * after. `fixture.pageSize` caps per_page, so a test can make the client turn pages.
 */
export async function startFakeGithub(fixture = { repos: {} }) {
  const requests = [];
  fixture.repos ??= {};
  const server = http.createServer(async (req, res) => {
    const url = new URL(req.url, "http://fake");
    const rawBody = req.method === "GET" || req.method === "HEAD" ? "" : await readBody(req);
    let body = null;
    try {
      body = rawBody ? JSON.parse(rawBody) : null;
    } catch {
      /* not JSON: recorded as null */
    }
    requests.push({
      method: req.method,
      path: req.url,
      headers: {
        accept: req.headers.accept,
        authorization: req.headers.authorization,
        "user-agent": req.headers["user-agent"],
      },
      body,
    });
    const send = (status, payload, headers = {}) => {
      if (payload === undefined) {
        res.writeHead(status, headers);
        return res.end();
      }
      const bytes = Buffer.isBuffer(payload) ? payload : Buffer.from(JSON.stringify(payload, null, 2));
      res.writeHead(status, {
        "content-type": Buffer.isBuffer(payload) ? "application/octet-stream" : "application/json; charset=utf-8",
        "content-length": bytes.length,
        ...headers,
      });
      res.end(bytes);
    };
    const docs = "https://docs.github.com/rest";
    const notFound = () => send(404, { message: "Not Found", documentation_url: docs });
    if (fixture.token && req.headers.authorization !== `Bearer ${fixture.token}`)
      return send(401, { message: "Bad credentials", documentation_url: docs });
    // a path the test says is failing (GitHub having a bad moment for one file): that status, whatever the query
    const failing = fixture.failures?.[url.pathname];
    if (failing) return send(failing, { message: "Server Error", documentation_url: docs });
    const base = `http://${req.headers.host}`;
    /** One page of a list, with GitHub's Link header when more pages follow. */
    const page = (items) => {
      const asked = Number(url.searchParams.get("per_page") ?? 30);
      const size = Math.max(1, Math.min(asked, fixture.pageSize ?? asked));
      const n = Math.max(1, Number(url.searchParams.get("page") ?? 1));
      const slice = items.slice((n - 1) * size, n * size);
      const headers = {};
      if (n * size < items.length) {
        const next = new URL(url.pathname + url.search, base);
        next.searchParams.set("page", String(n + 1));
        headers.link = `<${next.href}>; rel="next"`;
      }
      return send(200, slice, headers);
    };

    if (url.pathname === "/user/repos") {
      if (req.method !== "GET") return notFound();
      if (!req.headers.authorization) return send(401, { message: "Requires authentication", documentation_url: docs });
      const list = Object.entries(fixture.repos)
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([full, r], i) => ({
          id: i + 1,
          name: full.split("/")[1],
          full_name: full,
          owner: { login: full.split("/")[0] },
          private: false,
          fork: false,
          archived: !!r.archived,
          default_branch: "main",
          permissions: { admin: r.writable !== false, push: r.writable !== false, pull: true },
        }));
      return page(list);
    }
    const repoMatch = /^\/repos\/([^/]+)\/([^/]+)(\/.*)?$/.exec(url.pathname);
    if (!repoMatch) return notFound();
    const full = `${repoMatch[1]}/${repoMatch[2]}`;
    // the rest of the path, percent-decoded, so a branch named feat/x matches whether its slash was encoded or not
    const rest = decodeURIComponent(repoMatch[3] ?? "");
    const repo = fixture.repos[full];
    if (repo) {
      repo.tags ??= {};
      repo.pulls ??= [];
      const forbidden = () =>
        send(403, { message: "Resource not accessible by personal access token", documentation_url: docs });
      const branchJson = ([name, b]) => ({
        name,
        commit: { sha: b.sha, url: `${base}/repos/${full}/commits/${b.sha}` },
        protected: !!b.protected,
      });
      const pullJson = (p) => {
        const headSha = p.sha ?? repo.branches[p.head]?.sha ?? sha("0");
        const merged = !!p.merged;
        const state = p.state ?? (merged ? "closed" : "open");
        return {
          number: p.number,
          state,
          title: p.title ?? `${p.head} into ${p.base ?? "dev"}`,
          merged_at: merged ? "2026-10-10T00:00:00Z" : null,
          closed_at: state === "closed" ? "2026-10-10T00:00:00Z" : null,
          merge_commit_sha: merged ? sha(String(p.number)) : null,
          base: { ref: p.base ?? "dev", sha: repo.branches[p.base ?? "dev"]?.sha ?? sha("0") },
          head: { ref: p.head, sha: headSha, repo: { full_name: full } },
          html_url: `https://github.com/${full}/pull/${p.number}`,
        };
      };
      const refJson = (ref, s) => ({
        ref,
        node_id: sha256(ref).slice(0, 20),
        url: `${base}/repos/${full}/git/${ref}`,
        object: { sha: s, type: "commit", url: `${base}/repos/${full}/git/commits/${s}` },
      });
      if (req.method === "GET") {
        if (rest === "")
          return send(200, {
            id: 1,
            name: repoMatch[2],
            full_name: full,
            owner: { login: repoMatch[1] },
            private: false,
            fork: false,
            archived: !!repo.archived,
            default_branch: repo.defaultBranch ?? "main",
            permissions: { admin: repo.writable !== false, push: repo.writable !== false, pull: true },
          });
        if (rest === "/branches")
          return page(
            Object.entries(repo.branches)
              .sort(([a], [b]) => a.localeCompare(b))
              .map(branchJson),
          );
        if (rest === "/pulls") {
          const state = url.searchParams.get("state") ?? "open";
          const head = url.searchParams.get("head");
          const baseRef = url.searchParams.get("base");
          return page(
            repo.pulls
              .map(pullJson)
              .filter((p) => state === "all" || p.state === state)
              .filter((p) => !head || `${repoMatch[1]}:${p.head.ref}` === head)
              .filter((p) => !baseRef || p.base.ref === baseRef),
          );
        }
        const compare = /^\/compare\/(.+)\.\.\.(.+)$/.exec(rest);
        if (compare) {
          const b = repo.branches[compare[1]];
          const h = repo.branches[compare[2]];
          if (!b || !h) return notFound();
          const ahead = h.ahead ?? (h.sha === b.sha ? 0 : 1);
          return send(200, {
            status: ahead === 0 ? "identical" : "ahead",
            ahead_by: ahead,
            behind_by: 0,
            total_commits: ahead,
            commits: [],
          });
        }
        const ref = /^\/git\/ref\/(tags|heads)\/(.+)$/.exec(rest);
        if (ref) {
          // a branch's `movedTo` is a push that landed after the listing: the ref read answers it, the listing did not
          const b = repo.branches[ref[2]];
          const s = ref[1] === "tags" ? repo.tags[ref[2]] : (b?.movedTo ?? b?.sha);
          return s ? send(200, refJson(`refs/${ref[1]}/${ref[2]}`, s)) : notFound();
        }
      }
      if (req.method === "POST" && rest === "/git/refs") {
        if (repo.writable === false) return forbidden();
        const m = /^refs\/(tags|heads)\/(.+)$/.exec(body?.ref ?? "");
        if (!m || typeof body?.sha !== "string")
          return send(422, { message: "Validation Failed", documentation_url: docs });
        const store = m[1] === "tags" ? repo.tags : repo.branches;
        if (store[m[2]]) return send(422, { message: "Reference already exists", documentation_url: docs });
        if (m[1] === "tags") repo.tags[m[2]] = body.sha;
        else repo.branches[m[2]] = { sha: body.sha };
        return send(201, refJson(body.ref, body.sha));
      }
      const del = req.method === "DELETE" && /^\/git\/refs\/(tags|heads)\/(.+)$/.exec(rest);
      if (del) {
        if (repo.writable === false) return forbidden();
        const store = del[1] === "tags" ? repo.tags : repo.branches;
        if (!store[del[2]]) return send(422, { message: "Reference does not exist", documentation_url: docs });
        delete store[del[2]];
        return send(204);
      }
    }
    return notFound();
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const url = `http://127.0.0.1:${server.address().port}`;
  return {
    url,
    requests,
    fixture,
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
