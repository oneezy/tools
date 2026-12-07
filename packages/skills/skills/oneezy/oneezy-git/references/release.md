# Promote: release and release all

## Release scope

Read the scope from the session, never from a written list: Justin moves between projects.

- **release**: the repos this session landed into `dev`. When it landed none (typed fresh in a project chat), every repository checked out in the working area: the working directory when it is a checkout, else each checkout directly under it.
- **release all**: every repository Justin's account reaches: his own, his organizations' and the ones he collaborates on (`gh api 'user/repos?affiliation=owner,organization_member,collaborator' --paginate`). A repo this session cannot reach goes on the plan as unreached.

A repo in scope is **ready** when `dev` holds commits `main` lacks (`git rev-list --count origin/main..origin/dev` above 0) and `dev`'s head is green as in `SKILL.md`'s step 3. A repo with no `dev` branch, or with nothing new, is skipped. A repo he collaborates on without owning it, or a repo whose `AGENTS.md` keeps `main` for Justin's own word (layerdbiz/tridentcubed), is promoted only when his message names that repo; otherwise it is skipped with that reason. Only a ready repo reaches `main`.

## Plan

Write one line per repo in scope: the repo, ready or skipped and why, and the pull requests and commits `dev` carries since the last promotion. A red `dev` stops that repo's walk, and its line says so.

- In release, the plan goes into the report and the walk goes on.
- In release all, the plan is a message of its own. Wait for Justin's yes in this session before touching any repo; anything but a yes is a no.

## Per ready repo

Justin's release line is the whole approval: once he types it, every step below runs to the end with no further question.

0. **Versions and skill names**, only in oneezy/tools. Every pull request into `dev` that touches `packages/skills` or `packages/skills-sync` already passed the same checks (the `release-ready` job of `.github/workflows/automerge.yml`), so this step normally finds nothing to bump or migrate; it stays as the last guard. A version that is already out stops its release, so bump it first, in one pull request landed into `dev` through `SKILL.md`'s steps 1 to 4: minor when a `feat` landed since that release, else patch, titled with `/oneezy-naming`.
   - **Library**: when `dev` changed `packages/skills` since the last release and `library.version` in `packages/skills/skills-sync.json` (and `packages/skills/package.json`) equals the latest oneezy/skills release's version (its `release.json`), which the mirror's release refuses. In a cloud session, first attach oneezy/skills with push access through the session's add-repository tool; step 3 below needs it too.
   - **Skills Sync**: when `dev` changed `packages/skills-sync/src` since the commit that set its `version`, and that version is already on npm (`npm view @oneezy/skills-sync version`): `publish-skills-sync.yml` skips a published version, so no machine would get the change. Bump `version` in its `package.json` and `src/version.ts` together.

   **Skill names**, when the library changed: one shell call in the tools checkout on `dev`, `node packages/skills/skills/oneezy/oneezy-migrate/scripts/check.ts --owned --library . .`. It measures the library as this release will ship it against tools and every other active repo Justin's account reaches. Run `/oneezy-migrate` with that JSON. Its pull request into tools `dev` lands through `SKILL.md`'s steps 1 to 4 before the promotion, so the release carries it; every other repo gets its own pull request, `in review`, a held note or a `not reached` line. Keep the JSON's `counts` and migrate's report for the report.
1. **Promote**: open a pull request from `dev` into `main` titled `release: promote dev to main (<the landed PR's prefix or ticket, or the PRs carried>)`, whose body lists the commits since the last promotion. Merge it with a merge commit, so `dev` stays an ancestor of `main` and the next promotion carries only what is new. Then, in one shell call: fetch; fast-forward the local `main` ref (`git fetch origin main:main` when `main` is not checked out anywhere, `git pull --ff-only` in the checkout that has it); verify that `origin/main` contains the merge, that `git merge-base --is-ancestor origin/dev origin/main` holds, and that `git diff --quiet origin/dev origin/main` holds. Delete nothing: `dev` and `main` are permanent.
2. **Wait** for the checks on `origin/main`'s new head as in `SKILL.md`'s step 3. In a repo whose push to `main` cuts a release or publishes a package, such as oneezy/skills and oneezy/tools, that job is among them; keep what it released for the report.
3. **Publish the mirror**, only in oneezy/tools and only when the promotion changed `packages/skills`: one shell call from a checkout of the new `main`, `node packages/skills/scripts/publish-mirror.mjs --push`, with the push access step 0 attached. Then wait as in `SKILL.md`'s step 3 for the `land` run on the branch it names and the `library` release run it starts on oneezy/skills `main`, and keep the new `release-<n>` for the report.
4. **Fast-forward `dev`** once those checks have finished, green or red: one shell call in the repo's checkout, `node <skill-folder>/scripts/fast-forward-dev.mjs --promoted <release PR head.sha> --merge <release PR merge_commit_sha> --checks <green|red|pending>`, with the verdict from that wait. This script is the only route by which `dev` moves here. It moves `dev` only when every guard in its header holds; otherwise it leaves `dev` where it is, so newer work on `dev` stays untouched, and prints why. Keep its line for the report. After a fast-forward, `dev` and `main` are the same commit. After a skip, `main` keeps a merge commit `dev` lacks, and the next promotion carries it.

Done when every ready repo's `main` contains its `dev` with the same tree and green checks, and its `dev` line reads fast-forwarded, or skipped with the reason.
