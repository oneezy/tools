import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename, delimiter, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {afterEach, test} from 'node:test';
import {findBash} from '../../../scripts/git-bash.mjs';

const SCRIPTS = fileURLToPath(new URL('../skills/oneezy/oneezy-skills/scripts', import.meta.url));
const SKILL_SCRIPTS = 'packages/skills/skills/oneezy/oneezy-skills/scripts';
const BASH = findBash();
const dirs = [];
afterEach(() => {
  // a job start.sh left running in the background can still hold a folder on Windows for a moment
  for (const dir of dirs.splice(0))
    try {
      rmSync(dir, {recursive: true, force: true, maxRetries: 3});
    } catch {}
});

function machine() {
  const root = mkdtempSync(join(tmpdir(), 'oneezy-start-'));
  dirs.push(root);
  const bin = join(root, 'bin');
  const dev = join(root, 'dev');
  mkdirSync(bin);
  mkdirSync(dev);
  const gitconfig = join(root, 'gitconfig');
  writeFileSync(gitconfig, '[user]\n\tname = Test\n\temail = test@example.com\n[commit]\n\tgpgsign = false\n[init]\n\tdefaultBranch = main\n[core]\n\tautocrlf = false\n');
  const env = {
    ...process.env,
    GIT_CONFIG_GLOBAL: gitconfig,
    GIT_CONFIG_NOSYSTEM: '1',
    PATH: `${bin}${delimiter}${process.env.PATH}`,
    ONEEZY_SESSION_START_STATE: join(root, 'state'),
    CLAUDE_CODE_REMOTE: '',
    ONEEZY_TOOLS: '',
    GH_TOKEN: '',
    GITHUB_TOKEN: '',
  };
  return {root, bin, dev, env};
}

const git = (m, cwd, ...args) => execFileSync('git', args, {cwd, env: m.env, encoding: 'utf8'}).trim();
const write = (file, text) => {
  mkdirSync(join(file, '..'), {recursive: true});
  writeFileSync(file, text);
};
function commit(m, cwd, file, text, message = `edit ${file}`) {
  write(join(cwd, file), text);
  git(m, cwd, 'add', '--', file);
  git(m, cwd, 'commit', '-q', '-m', message);
  return git(m, cwd, 'rev-parse', 'HEAD');
}

function repo(m, name, {next = true, on = 'dev'} = {}) {
  const origin = join(m.root, `${name}.git`);
  const seed = join(m.root, `${name}-seed`);
  git(m, m.root, 'init', '-q', '--bare', origin);
  git(m, m.root, 'init', '-q', seed);
  git(m, seed, 'remote', 'add', 'origin', origin);
  commit(m, seed, 'README.md', 'one\n');
  git(m, seed, 'push', '-q', 'origin', 'HEAD:main');
  git(m, seed, 'checkout', '-q', '-b', 'dev');
  commit(m, seed, 'dev.txt', 'dev\n');
  git(m, seed, 'push', '-q', 'origin', 'dev');
  if (next) {
    git(m, seed, 'checkout', '-q', '-b', 'next');
    commit(m, seed, 'next.txt', 'next\n');
    git(m, seed, 'push', '-q', 'origin', 'next');
  }
  const work = join(m.dev, name);
  git(m, m.root, 'clone', '-q', origin, work);
  if (on !== 'main') git(m, work, 'checkout', '-q', on);
  return {origin, seed, work};
}

function advance(m, r, branch, file = `${branch}-more.txt`, text = 'more\n') {
  git(m, r.seed, 'checkout', '-q', branch);
  git(m, r.seed, 'pull', '-q', '--ff-only', 'origin', branch);
  const sha = commit(m, r.seed, file, text);
  git(m, r.seed, 'push', '-q', 'origin', branch);
  return sha;
}

function bash(m, script, args = [], {cwd = m.dev, input = '', env = {}} = {}) {
  const r = spawnSync(BASH, [script, ...args], {cwd, input, env: {...m.env, ...env}, encoding: 'utf8', timeout: 60_000});
  assert.equal(r.status, 0, `${basename(script)} exited ${r.status}: ${r.stderr}`);
  return r.stdout;
}
const branches = (m, args, opts) => bash(m, join(SCRIPTS, 'branches.sh'), args, opts);
const head = (m, cwd) => git(m, cwd, 'symbolic-ref', '--short', 'HEAD');
const tip = (m, cwd, ref) => git(m, cwd, 'rev-parse', ref);

function stub(m, name, body) {
  const file = join(m.bin, name);
  writeFileSync(file, `#!/usr/bin/env bash\n${body}\n`);
  chmodSync(file, 0o755);
  return file;
}

function tools(m) {
  const t = repo(m, 'tools', {next: false});
  write(join(t.seed, 'packages/skills/skills-sync.json'), '{}\n');
  write(join(t.seed, 'packages/skills/skills/oneezy/x/SKILL.md'), 'line one\nline two\nline three\n');
  git(m, t.seed, 'checkout', '-q', 'dev');
  git(m, t.seed, 'add', '-A');
  git(m, t.seed, 'commit', '-q', '-m', 'skills');
  git(m, t.seed, 'push', '-q', 'origin', 'dev');
  git(m, t.work, 'pull', '-q', '--ff-only');
  cpSync(SCRIPTS, join(t.work, SKILL_SCRIPTS), {recursive: true});
  write(join(t.work, '.git/info/exclude'), 'packages/skills/skills/oneezy/oneezy-skills/\npackages/skills-sync/dist/\n');
  git(m, t.work, 'remote', 'set-url', 'origin', 'https://github.com/oneezy/tools.git');
  git(m, t.work, 'config', `url.${t.origin}.insteadOf`, 'https://github.com/oneezy/tools.git');
  return {...t, scripts: join(t.work, SKILL_SCRIPTS)};
}

test('the main folder on dev moves to next, and main, dev and next come up to origin', () => {
  const m = machine();
  const r = repo(m, 'app', {on: 'dev'});
  const dev = advance(m, r, 'dev');
  const next = advance(m, r, 'next');
  const main = advance(m, r, 'main');
  const out = branches(m, [r.work]);
  assert.equal(head(m, r.work), 'next');
  assert.equal(tip(m, r.work, 'next'), next);
  assert.equal(tip(m, r.work, 'dev'), dev);
  assert.equal(tip(m, r.work, 'main'), main);
  assert.match(out, /switched from dev to next/);
  assert.match(out, /dev fast-forwarded to/);
});

test('a repository without next keeps its folder on dev and fast-forwards it', () => {
  const m = machine();
  const r = repo(m, 'lib', {next: false, on: 'main'});
  const dev = advance(m, r, 'dev');
  const out = branches(m, [r.work]);
  assert.equal(head(m, r.work), 'dev');
  assert.equal(tip(m, r.work, 'HEAD'), dev);
  assert.match(out, /switched from main to dev/);
});

test('a folder on a feature branch or with changes stays where it is, while the other branches still move', () => {
  const m = machine();
  const r = repo(m, 'app', {on: 'next'});
  git(m, r.work, 'checkout', '-q', '-b', 'feat/1-round');
  const next = advance(m, r, 'next');
  let out = branches(m, [r.work]);
  assert.equal(head(m, r.work), 'feat/1-round');
  assert.equal(tip(m, r.work, 'next'), next);
  assert.match(out, /on feat\/1-round; left alone/);

  git(m, r.work, 'checkout', '-q', 'dev');
  write(join(r.work, 'dev.txt'), 'unfinished\n');
  advance(m, r, 'dev');
  out = branches(m, [r.work]);
  assert.equal(head(m, r.work), 'dev');
  assert.equal(readFileSync(join(r.work, 'dev.txt'), 'utf8'), 'unfinished\n');
  assert.match(out, /on dev with 1 changed file; left on dev/);
});

test('untracked files never hold a folder back: they come along, and one the move would overwrite stops it with a warning', () => {
  const m = machine();
  const r = repo(m, 'app', {on: 'dev'});
  write(join(r.work, '.turbo/cache/x.log'), 'build cache\n');
  write(join(r.work, 'notes.txt'), 'mine\n');
  let out = branches(m, [r.work]);
  assert.equal(head(m, r.work), 'next');
  assert.match(out, /switched from dev to next/);
  assert.equal(readFileSync(join(r.work, '.turbo/cache/x.log'), 'utf8'), 'build cache\n');
  assert.equal(readFileSync(join(r.work, 'notes.txt'), 'utf8'), 'mine\n');

  advance(m, r, 'next', 'notes.txt', 'theirs\n');
  advance(m, r, 'next');
  out = branches(m, [r.work]);
  assert.match(out, /warning: .*next did not fast-forward to origin\/next: .*would be overwritten by merge: notes\.txt/);
  assert.equal(readFileSync(join(r.work, 'notes.txt'), 'utf8'), 'mine\n');
  assert.notEqual(tip(m, r.work, 'HEAD'), tip(m, r.work, 'origin/next'));
});

test('an ignored file the switch would overwrite stops it, so a .env is never lost', () => {
  const m = machine();
  const r = repo(m, 'app', {on: 'dev'});
  advance(m, r, 'dev', '.gitignore', '.env\n');
  git(m, r.work, 'pull', '-q', '--ff-only');
  git(m, r.seed, 'checkout', '-q', 'next');
  git(m, r.seed, 'merge', '-q', '--no-edit', 'origin/dev');
  write(join(r.seed, '.env'), 'committed\n');
  git(m, r.seed, 'add', '-f', '.env');
  git(m, r.seed, 'commit', '-q', '-m', 'env');
  git(m, r.seed, 'push', '-q', 'origin', 'next');
  write(join(r.work, '.env'), 'secret\n');
  const out = branches(m, [r.work]);
  assert.equal(head(m, r.work), 'dev');
  assert.match(out, /warning: .*could not switch from dev to next: .*would be overwritten by checkout: \.env/);
  assert.equal(readFileSync(join(r.work, '.env'), 'utf8'), 'secret\n');
});

test('a integration branch with commits origin lacks is never moved; one that only fell behind is', () => {
  const m = machine();
  const r = repo(m, 'app', {on: 'next'});
  const mine = commit(m, r.work, 'local.txt', 'mine\n');
  advance(m, r, 'next');
  const out = branches(m, [r.work]);
  assert.equal(tip(m, r.work, 'next'), mine);
  assert.match(out, /warning: .*next and origin\/next have each moved on/);
});

test('merged local branches go, each named with its old tip; kept names, unmerged work and worktrees stay', () => {
  const m = machine();
  const r = repo(m, 'app', {on: 'next'});
  git(m, r.work, 'branch', 'feat/2-done', 'origin/next');
  git(m, r.work, 'checkout', '-q', '-b', 'feat/3-squashed', 'origin/next');
  const squashed = commit(m, r.work, 'three.txt', 'three\n');
  advance(m, r, 'next', 'three.txt', 'three\n');
  git(m, r.work, 'checkout', '-q', '-b', 'feat/4-open', 'origin/next');
  commit(m, r.work, 'four.txt', 'four\n');
  for (const name of ['research/x', 'prototype/y', 'z-keep', 'feat/5-held']) git(m, r.work, 'branch', name, 'origin/next');
  git(m, r.work, 'worktree', 'add', '-q', join(m.root, 'held'), 'feat/5-held');
  git(m, r.work, 'checkout', '-q', 'next');
  const out = branches(m, [r.work]);
  const left = git(m, r.work, 'for-each-ref', '--format=%(refname:short)', 'refs/heads/').split('\n');
  assert.deepEqual(left.sort(), ['dev', 'feat/4-open', 'feat/5-held', 'main', 'next', 'prototype/y', 'research/x', 'z-keep']);
  assert.match(out, new RegExp(`feat/3-squashed \\(was ${squashed.slice(0, 7)}\\)`));
  assert.match(out, /deleted 2 merged branches/);
  const restore = readFileSync(join(r.work, '.git/oneezy-deleted-branches.log'), 'utf8');
  assert.match(restore, new RegExp(`^\\S+ ${squashed} feat/3-squashed$`, 'm'));
  assert.match(out, /git branch <name> <sha> restores one; every tip is in .*oneezy-deleted-branches\.log/);
});

test('a repository beside the session that stays behind says why', () => {
  const m = machine();
  const r = repo(m, 'notes', {next: false, on: 'dev'});
  write(join(r.work, 'dev.txt'), 'unfinished\n');
  write(join(r.work, '.claude/settings.local.json'), '{}\n');
  advance(m, r, 'dev');
  const out = branches(m, ['--others', m.dev]);
  assert.match(out, /\/notes: on dev with 1 changed file; 1 behind origin, not fast-forwarded/);
});

test('an origin that is gone is named once, then skipped quietly until it answers again', () => {
  const m = machine();
  const r = repo(m, 'old', {on: 'dev'});
  git(m, r.work, 'remote', 'set-url', 'origin', join(m.root, 'nowhere.git'));
  assert.match(branches(m, ['--others', m.dev]), /warning: .*\/old: origin .*nowhere\.git is gone .*skipped from now on/);
  assert.equal(branches(m, ['--others', m.dev]), '');
  git(m, r.work, 'remote', 'set-url', 'origin', r.origin);
  assert.match(branches(m, ['--others', m.dev]), /\/old: switched from dev to next/);
  assert.equal(existsSync(join(r.work, '.git/oneezy-origin-gone')), false);
});

test('local edits that already landed on origin no longer hold the folder back', () => {
  const m = machine();
  const r = repo(m, 'app', {next: false, on: 'dev'});
  advance(m, r, 'dev', 'dev.txt', 'dev\nlanded line\n');
  advance(m, r, 'dev', 'new.txt', 'brand new\n');
  write(join(r.work, 'dev.txt'), 'dev\nlanded line\n');
  write(join(r.work, 'new.txt'), 'brand new\n');
  write(join(r.work, '.turbo/x.log'), 'build cache\n');
  const out = branches(m, [r.work]);
  assert.equal(git(m, r.work, 'status', '--porcelain'), '?? .turbo/');
  assert.equal(tip(m, r.work, 'HEAD'), tip(m, r.work, 'origin/dev'));
  assert.match(out, /dropped 2 local edits already on origin\/dev \(git show origin\/dev:<path> gives each back\); dev fast-forwarded/);
});

test('edits that differ from origin are never dropped', () => {
  const m = machine();
  const r = repo(m, 'app', {next: false, on: 'dev'});
  advance(m, r, 'dev', 'dev.txt', 'dev\nlanded line\n');
  write(join(r.work, 'dev.txt'), 'dev\nmy own line\n');
  branches(m, [r.work]);
  assert.equal(readFileSync(join(r.work, 'dev.txt'), 'utf8'), 'dev\nmy own line\n');
  assert.notEqual(tip(m, r.work, 'HEAD'), tip(m, r.work, 'origin/dev'));
});

test('a staged edit that differs from origin is never dropped, even when the folder copy matches origin', () => {
  const m = machine();
  const r = repo(m, 'app', {next: false, on: 'dev'});
  advance(m, r, 'dev', 'dev.txt', 'dev\nlanded line\n');
  write(join(r.work, 'dev.txt'), 'staged-only work\n');
  git(m, r.work, 'add', 'dev.txt');
  write(join(r.work, 'dev.txt'), 'dev\nlanded line\n');
  const out = branches(m, [r.work]);
  assert.doesNotMatch(out, /dropped/);
  assert.equal(git(m, r.work, 'show', ':dev.txt'), 'staged-only work');
});

test("on startup a new thread's fresh claude branch moves onto origin's integration branch; on resume it stays", () => {
  const m = machine();
  const r = repo(m, 'app', {on: 'dev'});
  const wt = join(r.work, '.claude/worktrees/t1');
  git(m, r.work, 'worktree', 'add', '-q', '-b', 'claude/t1', wt, 'HEAD');
  const cut = tip(m, wt, 'HEAD');
  branches(m, ['--only', wt]);
  assert.equal(tip(m, wt, 'HEAD'), cut);
  const out = branches(m, ['--only', '--startup', wt]);
  assert.equal(tip(m, wt, 'HEAD'), tip(m, wt, 'origin/next'));
  assert.match(out, /thread branch claude\/t1 moved onto origin\/next/);

  const wt2 = join(r.work, '.claude/worktrees/t2');
  git(m, r.work, 'worktree', 'add', '-q', '-b', 'claude/t2', wt2, 'dev');
  const own = commit(m, wt2, 'work.txt', 'thread work\n');
  branches(m, ['--only', '--startup', wt2]);
  assert.equal(tip(m, wt2, 'HEAD'), own);
});

test('--only tends the session repository, --others the ones beside it; one without dev or next is not mentioned', () => {
  const m = machine();
  const a = repo(m, 'a', {on: 'dev'});
  const b = repo(m, 'b', {on: 'dev'});
  const plain = join(m.dev, 'plain');
  git(m, m.root, 'init', '-q', plain);
  commit(m, plain, 'x.txt', 'x\n');
  branches(m, ['--only', a.work]);
  assert.equal(head(m, a.work), 'next');
  assert.equal(head(m, b.work), 'dev');
  const out = branches(m, ['--others', a.work]);
  assert.equal(head(m, b.work), 'next');
  assert.doesNotMatch(out, /plain/);
  assert.doesNotMatch(out, /\/a:/);
});

test('an origin out of reach is one warning and changes nothing', () => {
  const m = machine();
  const r = repo(m, 'app', {on: 'dev'});
  git(m, r.work, 'remote', 'set-url', 'origin', 'ssh://git.example.invalid/app.git');
  const offline = {GIT_SSH_COMMAND: 'sh -c "echo ssh: connect to host git.example.invalid port 22: Network is unreachable >&2; exit 255"'};
  for (let run = 0; run < 2; run++) {
    const out = branches(m, [r.work], {env: offline});
    assert.equal(head(m, r.work), 'dev');
    assert.match(out, /warning: .*fetch of origin failed: ssh: connect to host .*Network is unreachable/);
  }
});

test('once the budget is spent no fetch starts, and the repositories left are counted', () => {
  const m = machine();
  const r = repo(m, 'app', {on: 'dev'});
  const out = branches(m, ['--budget', '0', r.work]);
  assert.equal(head(m, r.work), 'dev');
  assert.match(out, /warning: 1 repository not fetched: the 0 s budget was spent/);
});

test('install runs vp install --frozen-lockfile only when node_modules is missing or the lockfile changed', () => {
  const m = machine();
  const calls = join(m.root, 'vp-calls');
  stub(m, 'vp', `echo "$PWD $*" >> '${calls.replaceAll('\\', '/')}'\nmkdir -p node_modules && touch node_modules/.modules.yaml`);
  const app = join(m.root, 'app');
  write(join(app, 'package.json'), '{}\n');
  write(join(app, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n');
  const install = (folder = app) => bash(m, join(SCRIPTS, 'install.sh'), [folder]);
  assert.match(install(), /dependencies installed \(no node_modules yet; vp install --frozen-lockfile/);
  assert.equal(install(), '');
  const later = new Date(Date.now() + 5_000);
  utimesSync(join(app, 'pnpm-lock.yaml'), later, later);
  assert.match(install(), /dependencies installed \(pnpm-lock.yaml changed/);
  assert.equal(readFileSync(calls, 'utf8').trim().split('\n').length, 2);
  assert.match(readFileSync(calls, 'utf8'), /install --frozen-lockfile/);

  const none = join(m.root, 'none');
  mkdirSync(none);
  assert.equal(install(none), '');
});

test('install says so when vp fails, or is not there', () => {
  const m = machine();
  const app = join(m.root, 'app');
  write(join(app, 'package.json'), '{}\n');
  stub(m, 'vp', 'echo "ERR_PNPM_OUTDATED_LOCKFILE lockfile is out of date"; exit 1');
  assert.match(bash(m, join(SCRIPTS, 'install.sh'), [app]), /warning: .*failed \(exit 1, no node_modules yet\): ERR_PNPM_OUTDATED_LOCKFILE/);
  stub(m, 'vp', 'mkdir -p node_modules && touch node_modules/.modules.yaml');
  assert.match(bash(m, join(SCRIPTS, 'install.sh'), [app]), /dependencies installed \(the last install did not finish/);
  assert.equal(bash(m, join(SCRIPTS, 'install.sh'), [app]), '');
  rmSync(join(app, 'node_modules'), {recursive: true});
  stub(m, 'vp', 'echo "ERR_PNPM_OUTDATED_LOCKFILE lockfile is out of date"; exit 1');
  bash(m, join(SCRIPTS, 'install.sh'), [app]);
  // off Windows only, where PATH is one list of the folders bash finds its tools in
  if (process.platform === 'win32') return;
  rmSync(join(m.bin, 'vp'));
  const path = ['git', 'date', 'sed', 'dirname'].map(dirnameOf).join(delimiter);
  const out = bash(m, join(SCRIPTS, 'install.sh'), [app], {env: {PATH: path}});
  assert.match(out, /warning: .*vp is not on PATH/);
});

test('install with no time left says so instead of starting an install it cannot finish', () => {
  const m = machine();
  const app = join(m.root, 'app');
  write(join(app, 'package.json'), '{}\n');
  const calls = join(m.root, 'vp-calls');
  stub(m, 'vp', `echo "$*" >> '${calls.replaceAll('\\', '/')}'`);
  const out = bash(m, join(SCRIPTS, 'install.sh'), ['--budget', '0', app]);
  assert.match(out, /warning: .*no time left in this session start; run vp install --frozen-lockfile there/);
  assert.equal(existsSync(calls), false);
});

function dirnameOf(command) {
  const r = spawnSync(BASH, ['-c', `dirname "$(command -v ${command})"`], {encoding: 'utf8'});
  return r.stdout.trim();
}

/** Waits until the background skills sync start.sh detached has written skills.done and let its lock go. */
function settled(m, timeout = 30_000) {
  const state = m.env.ONEEZY_SESSION_START_STATE;
  const done = join(state, 'skills.done');
  for (const until = Date.now() + timeout; Date.now() < until; ) {
    const at = existsSync(done) ? statSync(done).mtimeMs : 0;
    if (at > (m.settled ?? 0) && !existsSync(join(state, 'skills.lock'))) return (m.settled = at);
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 100);
  }
  assert.fail('the background skills sync did not finish');
}
const echoCli = (m) => {
  const cli = join(m.root, 'fake-cli.mjs');
  writeFileSync(cli, "console.log('sync ' + process.argv.slice(2).join(' '))\n");
  return cli;
};

test('a session started outside any repository installs in the repositories inside it that were installed before, and --last shows what it printed', () => {
  const m = machine();
  const t = tools(m);
  const worked = repo(m, 'worked', {on: 'next'});
  const never = repo(m, 'never', {on: 'next'});
  for (const r of [worked, never]) write(join(r.work, 'package.json'), '{}\n');
  write(join(worked.work, 'node_modules/.modules.yaml'), 'old\n');
  const later = new Date(Date.now() + 5_000);
  write(join(worked.work, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n');
  utimesSync(join(worked.work, 'pnpm-lock.yaml'), later, later);
  write(join(never.work, 'pnpm-lock.yaml'), 'lockfileVersion: 9\n');
  const calls = join(m.root, 'vp-calls');
  stub(m, 'vp', `echo "\${PWD##*/}" >> '${calls.replaceAll('\\', '/')}'\ntouch node_modules/.modules.yaml`);
  const out = bash(m, join(t.scripts, 'start.sh'), ['codex'], {cwd: m.dev, env: {SKILLS_SYNC_CLI: echoCli(m)}});
  assert.match(out, /\/worked: dependencies installed \(pnpm-lock\.yaml changed/);
  assert.doesNotMatch(out, /\/never: dependencies/);
  assert.deepEqual(readFileSync(calls, 'utf8').trim().split('\n'), ['worked']);
  const last = bash(m, join(t.scripts, 'start.sh'), ['--last']);
  assert.match(last, /^session start: last ran at \S+ in /m);
  assert.match(last, /\/worked: dependencies installed/);
  settled(m);
});

test('start.sh runs the session and the repositories beside it, installs after the branches moved, and shows the sync next time', () => {
  const m = machine();
  const t = tools(m);
  const app = repo(m, 'app', {on: 'dev'});
  const other = repo(m, 'other', {on: 'dev'});
  advance(m, app, 'next', 'package.json', '{}\n');
  stub(m, 'vp', 'mkdir -p node_modules && touch node_modules/.modules.yaml');
  const start = () =>
    bash(m, join(t.scripts, 'start.sh'), ['claude-code'], {
      cwd: app.work,
      input: '{"session_id":"x","source":"startup","hook_event_name":"SessionStart"}',
      env: {SKILLS_SYNC_CLI: echoCli(m)},
    });
  const out = start();
  const lines = out.trim().split('\n');
  assert.equal(head(m, app.work), 'next');
  assert.equal(head(m, other.work), 'next');
  assert.match(lines[0], /\/app: .*switched from dev to next/);
  assert.match(out, /\/app: dependencies installed/);
  assert.match(out, /\/other: .*switched from dev to next/);
  assert.doesNotMatch(out, /sync hook/);
  settled(m);
  assert.equal(start().trim().split('\n')[0], 'sync hook');
  settled(m);
  const heldByAnotherSync = join(m.env.ONEEZY_SESSION_START_STATE, 'skills.lock');
  mkdirSync(heldByAnotherSync);
  assert.match(start(), /^sync hook$/m);
  assert.doesNotMatch(start(), /sync hook/);
  rmSync(heldByAnotherSync, {recursive: true});
});

test('a slow or hung skills sync never delays or fails the session start', () => {
  const m = machine();
  const t = tools(m);
  const marks = join(m.root, 'syncs');
  const cli = join(m.root, 'hung-cli.mjs');
  writeFileSync(cli, `import {appendFileSync} from 'node:fs';\nappendFileSync(${JSON.stringify(marks)}, 'x');\nsetTimeout(() => {}, 60_000);\n`);
  const env = {SKILLS_SYNC_CLI: cli, ONEEZY_SKILLS_SYNC_LIMIT: '4'};
  for (let i = 0; i < 2; i++) {
    const started = Date.now();
    const out = bash(m, join(t.scripts, 'start.sh'), ['codex'], {cwd: m.dev, env});
    assert.ok(Date.now() - started < 5_000, `start ${i + 1} took ${Date.now() - started} ms`);
    assert.equal(out, '');
  }
  settled(m);
  assert.equal(readFileSync(marks, 'utf8'), 'x', 'a second start did not sync beside the first');
  const out = bash(m, join(t.scripts, 'start.sh'), ['codex'], {cwd: m.dev, env: {SKILLS_SYNC_CLI: echoCli(m)}});
  assert.match(out, /^warning: skills sync did not finish in 4 s; the next session start runs it again$/m);
  settled(m);
});

test('a failed sync is one warning at the next start, and --last shows the last run any time', () => {
  const m = machine();
  const t = tools(m);
  const cli = join(m.root, 'failing-cli.mjs');
  writeFileSync(cli, "console.log('red line'); process.exit(3)\n");
  const start = (env) => bash(m, join(t.scripts, 'start.sh'), ['codex'], {cwd: m.dev, env});
  assert.match(bash(m, join(t.scripts, 'start.sh'), ['--last']), /no run recorded on this machine yet/);
  assert.equal(start({SKILLS_SYNC_CLI: cli}), '');
  settled(m);
  const last = bash(m, join(t.scripts, 'start.sh'), ['--last']);
  assert.match(last, /skills sync: last finished 0 min ago, exit 3/);
  assert.match(last, /red line\nwarning: skills sync ended with exit 3/);
  assert.match(start({SKILLS_SYNC_CLI: echoCli(m)}), /red line\nwarning: skills sync ended with exit 3/);
  settled(m);
  assert.match(bash(m, join(t.scripts, 'start.sh'), ['--last']), /exit 0\nsync hook/);
});

test('a job still running when the budget is spent is one warning line, and start.sh ends on time', () => {
  const m = machine();
  const t = tools(m);
  const app = repo(m, 'app', {on: 'dev'});
  write(join(app.work, 'package.json'), '{}\n');
  const installWhoseChildKeepsItsOutputOpen = 'sleep 45 &';
  stub(m, 'vp', installWhoseChildKeepsItsOutputOpen);
  const budgetThatLeavesInstallItsTenSecondsAfterSlowWindowsBranches = 30;
  const started = Date.now();
  const env = {SKILLS_SYNC_CLI: echoCli(m), ONEEZY_SESSION_START_BUDGET: String(budgetThatLeavesInstallItsTenSecondsAfterSlowWindowsBranches)};
  const out = bash(m, join(t.scripts, 'start.sh'), ['codex'], {cwd: app.work, env});
  assert.ok(Date.now() - started < 38_000, `took ${Date.now() - started} ms`);
  assert.match(out, /warning: this repository's branches and install did not finish in 30 s; the next session start runs it again/);
  settled(m);
});

test('in a cloud session only the skills sync and the name check run', () => {
  const m = machine();
  const t = tools(m);
  const app = repo(m, 'app', {on: 'dev'});
  const env = {SKILLS_SYNC_CLI: echoCli(m), CLAUDE_CODE_REMOTE: 'true'};
  assert.equal(bash(m, join(t.scripts, 'start.sh'), ['claude-code'], {cwd: app.work, env}), '');
  settled(m);
  assert.equal(bash(m, join(t.scripts, 'start.sh'), ['claude-code'], {cwd: app.work, env}).trim(), 'sync hook');
  assert.equal(head(m, app.work), 'dev');
  settled(m);
});

test("the session start warns once when the session's repository names a skill the latest release dropped", () => {
  const m = machine();
  const t = tools(m);
  cpSync(join(SCRIPTS, '../../oneezy-migrate/scripts'), join(t.work, 'packages/skills/skills/oneezy/oneezy-migrate/scripts'), {recursive: true});
  write(join(t.work, '.git/info/exclude'), 'packages/skills/skills/oneezy/\npackages/skills-sync/dist/\n');
  const app = repo(m, 'app', {on: 'next'});
  commit(m, app.work, 'AGENTS.md', '# Rules\n\nRun `/alpha-old` before a release.\n');
  const state = m.env.ONEEZY_SESSION_START_STATE;
  write(
    join(state, 'skill-names.json'),
    JSON.stringify({
      repo: 'owner/library',
      tag: 'release-2',
      commit: null,
      names: {alpha: ['alpha-new']},
      stale: [{plugin: 'alpha', skill: 'alpha-old', kind: 'renamed', toPlugin: 'alpha', to: 'alpha-new', since: 'release-2'}],
      warnings: [],
    }),
  );
  const env = {SKILLS_SYNC_CLI: echoCli(m), CLAUDE_CODE_REMOTE: 'true'};
  const out = bash(m, join(t.scripts, 'start.sh'), ['claude-code'], {cwd: app.work, env});
  assert.match(out, /^warning: app names 1 skill the latest release dropped or renamed \(AGENTS\.md:3 \/alpha-old, renamed\); run \/oneezy-migrate for this repo$/m);
  settled(m);
});

// a copy of what skills-sync's hooks.ts hookCommand writes for Claude Code
const entry = (claude, codex, id) =>
  `IFS=; f=; for s in '${codex}'/plugins/cache/*/oneezy/*/skills/oneezy-skills/scripts/start.sh ` +
  `'${claude}'/plugins/synced/*/oneezy/skills/oneezy-skills/scripts/start.sh; do test -f $s && f=$s; done; ` +
  `case $f in ?*) exec \${BASH:-bash} $f ${id};; esac; exec npx @oneezy/skills-sync@latest hook`;

test('the hook entry run by bash as sh (POSIX mode, as Git Bash runs it) finds the installed start.sh, which still tends the branches', {skip: process.platform === 'win32'}, () => {
  const m = machine();
  const app = repo(m, 'app', {on: 'dev'});
  const claude = join(m.root, 'claude home');
  cpSync(SCRIPTS, join(claude, 'plugins/synced/org_1/oneezy/skills/oneezy-skills/scripts'), {recursive: true});
  const sh = join(m.bin, 'sh');
  execFileSync('ln', ['-s', join(dirnameOf(BASH), basename(BASH)), sh]);
  const run = () =>
    spawnSync(sh, ['-c', entry(claude, join(m.root, 'codex'), 'claude-code')], {
      cwd: app.work,
      input: '{"source":"startup"}',
      env: {...m.env, SKILLS_SYNC_CLI: echoCli(m)},
      encoding: 'utf8',
      timeout: 60_000,
    });
  const r = run();
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /\/app: .*switched from dev to next/);
  assert.equal(head(m, app.work), 'next');
  settled(m);
  assert.match(run().stdout, /^sync hook$/m);
  settled(m);
});

test("Codex's start.sh hands over to the newest version it keeps, 0.54.10 before 0.54.9", () => {
  const m = machine();
  const cache = join(m.root, 'codex/plugins/cache/oneezy-skills/oneezy');
  const at = (version) => join(cache, version, 'skills/oneezy-skills/scripts');
  cpSync(SCRIPTS, at('0.54.9'), {recursive: true});
  cpSync(SCRIPTS, at('0.54.10'), {recursive: true});
  writeFileSync(join(at('0.54.10'), 'sync.sh'), 'echo "newest $1"\n');
  const env = {SKILLS_SYNC_CLI: echoCli(m), CLAUDE_CODE_REMOTE: 'true'};
  for (const version of ['0.54.9', '0.54.10']) {
    bash(m, join(at(version), 'start.sh'), ['codex'], {env});
    settled(m);
    assert.equal(bash(m, join(at(version), 'start.sh'), ['--last'], {env}).split('\n')[1], 'newest hook', version);
  }
});

function fakeGh(m, {open = ''} = {}) {
  const calls = join(m.root, 'gh-calls');
  stub(m, 'gh', [
    'if [ "$1" = auth ]; then exit 0; fi',
    `echo "$*" >> '${calls.replaceAll('\\', '/')}'`,
    'case "$*" in',
    `  *"-X GET"*) ${open ? `echo '[{"number":7,"html_url":"${open}"}]'` : "echo '[]'"} ;;`,
    `  *"-X POST"*) cat > /dev/null; echo '{"number":8,"html_url":"https://github.com/oneezy/tools/pull/8"}' ;;`,
    'esac',
  ].join('\n'));
  return calls;
}

test("push-skills.sh sends tools' skill edits to dev as a pull request and leaves the tools folder as it was", () => {
  const m = machine();
  const t = tools(m);
  const project = repo(m, 'app', {on: 'next'});
  const calls = fakeGh(m);
  const skill = join(t.work, 'packages/skills/skills/oneezy/x/SKILL.md');
  write(skill, 'line one\nline two, edited\nline three\n');
  write(join(t.work, 'packages/skills/skills/oneezy/x/references/new.md'), 'new reference\n');
  const before = git(m, t.work, 'status', '--porcelain');
  const out = bash(m, join(t.scripts, 'push-skills.sh'), [], {cwd: project.work});
  assert.match(out, /skills: 2 skill files from .* sent to tools dev in https:\/\/github.com\/oneezy\/tools\/pull\/8/);
  assert.equal(git(m, t.work, 'status', '--porcelain'), before);
  assert.equal(head(m, t.work), 'dev');
  const branch = git(m, t.origin, 'for-each-ref', '--format=%(refname:short)', 'refs/heads/skills/');
  assert.match(branch, /^skills\/edits-/);
  assert.equal(git(m, t.origin, 'rev-parse', `${branch}^`), git(m, t.origin, 'rev-parse', 'dev'));
  assert.equal(git(m, t.origin, 'show', `${branch}:packages/skills/skills/oneezy/x/SKILL.md`), 'line one\nline two, edited\nline three');
  assert.equal(git(m, t.origin, 'show', `${branch}:packages/skills/skills/oneezy/x/references/new.md`), 'new reference');
  assert.match(readFileSync(calls, 'utf8'), /-X POST \/repos\/oneezy\/tools\/pulls/);

  git(m, t.seed, 'fetch', '-q', 'origin', branch);
  git(m, t.seed, 'checkout', '-q', 'dev');
  git(m, t.seed, 'merge', '-q', '--squash', 'FETCH_HEAD');
  git(m, t.seed, 'commit', '-q', '-m', 'squash');
  git(m, t.seed, 'push', '-q', 'origin', 'dev');
  const tended = branches(m, ['--only', t.work]);
  assert.match(tended, /dropped 2 local edits already on origin\/dev \(git show origin\/dev:<path> gives each back\); dev fast-forwarded/);
  assert.equal(git(m, t.work, 'status', '--porcelain'), '');
});

test('pushing again while the pull request is open adds a commit to the same branch, without a force', () => {
  const m = machine();
  const t = tools(m);
  const project = repo(m, 'app', {on: 'next'});
  fakeGh(m);
  const skill = join(t.work, 'packages/skills/skills/oneezy/x/SKILL.md');
  write(skill, 'line one\nfirst edit\nline three\n');
  bash(m, join(t.scripts, 'push-skills.sh'), [], {cwd: project.work});
  const branch = git(m, t.origin, 'for-each-ref', '--format=%(refname:short)', 'refs/heads/skills/');
  const first = git(m, t.origin, 'rev-parse', branch);
  const calls = fakeGh(m, {open: 'https://github.com/oneezy/tools/pull/7'});
  writeFileSync(calls, '');
  write(skill, 'line one\nsecond edit\nline three\n');
  const out = bash(m, join(t.scripts, 'push-skills.sh'), [], {cwd: project.work});
  assert.match(out, /added to https:\/\/github.com\/oneezy\/tools\/pull\/7/);
  assert.equal(git(m, t.origin, 'rev-parse', `${branch}^`), first);
  assert.doesNotMatch(readFileSync(calls, 'utf8'), /POST/);
  assert.match(bash(m, join(t.scripts, 'push-skills.sh'), [], {cwd: project.work}), /already wait in/);
});

test('push-skills.sh sends nothing when tools is clean or off dev, and leaves a retry when the edits conflict', () => {
  const m = machine();
  const t = tools(m);
  const project = repo(m, 'app', {on: 'next'});
  fakeGh(m);
  const run = () => bash(m, join(t.scripts, 'push-skills.sh'), [], {cwd: project.work});
  assert.equal(run(), '');

  write(join(t.work, 'packages/skills/skills/oneezy/x/SKILL.md'), 'line one\nmine\nline three\n');
  git(m, t.work, 'checkout', '-q', '-b', 'feat/9-skill');
  assert.match(run(), /tools is on feat\/9-skill, so its skill edits belong to that branch; not sent/);
  git(m, t.work, 'checkout', '-q', 'dev');

  advance(m, t, 'dev', 'packages/skills/skills/oneezy/x/SKILL.md', 'line one\ntheirs\nline three\n');
  assert.match(run(), /warning: skills: the skill edits in .* conflict with tools dev/);
  const pending = git(m, t.work, 'rev-parse', '--path-format=absolute', '--git-path', 'oneezy-skill-edits.pending');
  assert.ok(existsSync(pending));
  assert.equal(git(m, t.origin, 'for-each-ref', 'refs/heads/skills/'), '');
});

test('dev.sh is off in the cloud, without a tools checkout, and in tools itself', () => {
  const m = machine();
  const lone = repo(m, 'lone', {on: 'next'});
  assert.match(bash(m, join(SCRIPTS, 'dev.sh'), [], {cwd: lone.work, env: {CLAUDE_CODE_REMOTE: 'true'}}), /off in a cloud session/);
  const copy = join(m.root, 'loose-scripts');
  cpSync(SCRIPTS, copy, {recursive: true});
  assert.match(bash(m, join(copy, 'dev.sh'), [], {cwd: lone.work}), /off, no oneezy\/tools checkout beside/);
  const t = tools(m);
  assert.match(bash(m, join(t.scripts, 'dev.sh'), [], {cwd: t.work}), /tools' own pnpm dev links and watches the skills/);
});

test("dev.sh keeps tools current on dev, sets the project up and hands over to the library's watcher", () => {
  const m = machine();
  const t = tools(m);
  const project = repo(m, 'app', {on: 'next'});
  const dev = advance(m, t, 'dev');
  const calls = join(m.root, 'calls');
  stub(m, 'vp', `echo "vp $*" >> '${calls.replaceAll('\\', '/')}'`);
  write(join(t.work, 'packages/skills-sync/dist/src/cli.js'), `require('fs').appendFileSync(${JSON.stringify(calls)}, 'cli ' + process.argv.slice(2).join(' ') + '\\n')\n`);
  write(join(t.work, 'packages/skills-sync/dist/src/package.json'), '{"type":"commonjs"}\n');
  bash(m, join(t.scripts, 'dev.sh'), ['oneezy', 'trident'], {cwd: project.work});
  assert.equal(tip(m, t.work, 'HEAD'), dev);
  const log = readFileSync(calls, 'utf8').trim().split('\n');
  assert.equal(log[0], 'vp run --cache @oneezy/skills-sync#build');
  assert.match(log[1], /^cli develop setup oneezy trident --repo .*tools\/packages\/skills --root .*app$/);
  assert.match(log[2], /^cli develop watch --root .*app$/);
});
