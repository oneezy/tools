import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {dirname, join} from 'node:path';
import {afterEach, test} from 'node:test';
import {fileURLToPath, pathToFileURL} from 'node:url';
import {root} from '../scripts/check-skills.mjs';

const CHECK = fileURLToPath(new URL('../skills/oneezy/migrate/scripts/check.ts', import.meta.url));
const dirs = [];
afterEach(() => {
  for (const dir of dirs.splice(0)) rmSync(dir, {recursive: true, force: true});
});

const write = (file, text) => {
  mkdirSync(dirname(file), {recursive: true});
  writeFileSync(file, text);
};
const temp = () => {
  const dir = mkdtempSync(join(tmpdir(), 'oneezy-check-'));
  dirs.push(dir);
  return dir;
};
const git = (cwd, ...args) => execFileSync('git', args, {cwd, encoding: 'utf8', env: {...process.env, ...GIT}}).trim();
const GIT = {GIT_CONFIG_NOSYSTEM: '1', GIT_AUTHOR_NAME: 't', GIT_AUTHOR_EMAIL: 't@example.com', GIT_COMMITTER_NAME: 't', GIT_COMMITTER_EMAIL: 't@example.com'};

const releaseJson = (release, previous, commit, plugins) => ({
  schema: 3,
  release,
  previous,
  source: {repo: 'owner/library', commit},
  plugins: Object.fromEntries(
    Object.entries(plugins).map(([id, skills]) => [
      id,
      {version: '1.0.0', files: Object.fromEntries(skills.flatMap((s) => [[`skills/${s}/SKILL.md`, 'aa'], [`skills/${s}/references/x.md`, 'bb']]))},
    ]),
  ),
});

/** Two releases as GitHub serves them, and, unless record is false, the record the latest one carries as an asset. */
function releases({record = true} = {}) {
  const base = temp();
  const one = {alpha: ['alpha-old', 'alpha-keep', 'shared'], beta: ['tdd', 'write'], gone: ['gone-skill']};
  const two = {alpha: ['alpha-new', 'alpha-keep'], beta: ['tdd', 'shared']};
  write(join(base, 'releases/download/release-1/release.json'), JSON.stringify(releaseJson('release-1', null, 'c1', one)));
  write(join(base, 'releases/latest/download/release.json'), JSON.stringify(releaseJson('release-2', 'release-1', 'c2', two)));
  if (record)
    write(
      join(base, 'releases/download/release-2/skill-changes.json'),
      JSON.stringify({
        schema: 1,
        changes: [
          {
            date: '2026-01-02',
            library: '0.2.0',
            removed: [{plugin: 'gone', skill: 'gone-skill'}, {plugin: 'beta', skill: 'write'}],
            renamed: [
              {plugin: 'alpha', skill: 'alpha-old', toPlugin: 'alpha', to: 'alpha-new'},
              {plugin: 'alpha', skill: 'shared', toPlugin: 'beta', to: 'shared'},
            ],
          },
        ],
      }),
    );
  return {base, flags: ['--release-repo', 'owner/library', '--release-base', pathToFileURL(join(base, 'releases')).href]};
}

function project(files) {
  const dir = join(temp(), 'project');
  for (const [file, text] of Object.entries(files)) write(join(dir, file), text);
  git(dirname(dir), 'init', '-q', dir);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-q', '-m', 'docs');
  return dir;
}

function check(args, {status = 0} = {}) {
  const r = spawnSync(process.execPath, [CHECK, ...args], {encoding: 'utf8', timeout: 60_000});
  assert.equal(r.status, status, r.stderr);
  return r;
}
const report = (args) => JSON.parse(check(args).stdout);

const AGENTS = [
  '# Rules',
  'Run `/alpha-old` then `/alpha:alpha-old`.',
  'Use /alpha:shared and $beta:tdd.',
  'We write tests. Call /write or `write`.',
  'Old: /gone:anything and gone-skill.',
  'Typo: /alpha:nope, and pnpm alpha:dev runs.',
  'See https://example.com/alpha-old-thing.',
].join('\n');

test('each name the latest release dropped, renamed or moved is found with its file, line and replacement', () => {
  const {flags} = releases();
  const repo = project({'AGENTS.md': AGENTS, 'docs/research/2026-01-01-notes.md': 'Ran /alpha-old.\n', 'test/fixtures/x.md': 'Ran /alpha-old.\n'});
  const out = report([...flags, '--cache', temp(), repo]);
  assert.equal(out.release.tag, 'release-2');
  assert.deepEqual(out.plugins, {alpha: ['alpha-keep', 'alpha-new'], beta: ['shared', 'tdd']});
  assert.deepEqual(
    out.stale.map((s) => `${s.plugin}:${s.skill} ${s.kind} ${s.toPlugin}:${s.to}`),
    ['alpha:alpha-old renamed alpha:alpha-new', 'alpha:shared moved beta:shared', 'beta:write removed null:null', 'gone:gone-skill removed null:null'],
  );
  const found = out.repos[0].findings.map((f) => `${f.file}:${f.line} ${f.match} ${f.kind} ${f.replacement} ${f.leave}`);
  assert.deepEqual(found, [
    'AGENTS.md:2 alpha:alpha-old renamed alpha:alpha-new null',
    'AGENTS.md:2 /alpha-old renamed /alpha:alpha-new null',
    'AGENTS.md:3 alpha:shared moved beta:shared null',
    'AGENTS.md:4 /write removed null null',
    'AGENTS.md:4 `write` removed null null',
    'AGENTS.md:5 gone:anything removed null null',
    'AGENTS.md:5 gone-skill removed null null',
    'AGENTS.md:6 alpha:nope unknown null null',
    'docs/research/2026-01-01-notes.md:1 /alpha-old renamed /alpha:alpha-new history',
    'test/fixtures/x.md:1 /alpha-old renamed /alpha:alpha-new fixture',
  ]);
  assert.deepEqual(out.counts, {change: 7, unknown: 1, leave: 2});
});

test('a call or a mention is replaced by plugin:skill, and a folder of the old name by the new folder name', () => {
  const {flags} = releases();
  const repo = project({'AGENTS.md': 'Run $alpha-old, the `alpha-old` skill, in skills/alpha/alpha-old/SKILL.md or alpha-old/scripts/x.sh.\n'});
  const out = report([...flags, '--cache', temp(), repo]);
  assert.deepEqual(
    out.repos[0].findings.map((f) => `${f.match} ${f.replacement}`),
    ['$alpha-old $alpha:alpha-new', 'alpha-old alpha:alpha-new', 'alpha-old alpha-new', 'alpha-old alpha-new'],
  );
});

/** A release that renamed `oneezy:oneezy-skills` and `oneezy:oneezy-apps`, names that still name something else. */
function stillNamed() {
  const base = temp();
  const names = {oneezy: ['apps', 'skills']};
  write(join(base, 'releases/latest/download/release.json'), JSON.stringify(releaseJson('release-9', 'release-8', 'c9', names)));
  const renamed = ['skills', 'apps'].map((to) => ({plugin: 'oneezy', skill: `oneezy-${to}`, toPlugin: 'oneezy', to}));
  write(join(base, 'releases/download/release-9/skill-changes.json'), JSON.stringify({schema: 1, changes: [{date: '2026-12-10', library: '0.62.0', removed: [], renamed}]}));
  return ['--release-repo', 'owner/library', '--release-base', pathToFileURL(join(base, 'releases')).href];
}

test('an old skill name that still names the marketplace or a state folder is stale only where it is called', () => {
  const repo = project({
    'README.md': [
      'Install with `claude plugin install oneezy@oneezy-skills`, update with `claude plugin marketplace update oneezy-skills`.',
      'State lives in `%LOCALAPPDATA%\\oneezy-apps\\logs` and `~/.local/state/oneezy-apps/logs`.',
      'Run `/oneezy-skills update`, `$oneezy-apps check` or oneezy:oneezy-skills.',
    ].join('\n'),
  });
  const out = report([...stillNamed(), '--cache', temp(), repo]);
  assert.deepEqual(
    out.repos[0].findings.map((f) => `${f.line} ${f.match} ${f.replacement}`),
    ['3 oneezy:oneezy-skills oneezy:skills', '3 $oneezy-apps $oneezy:apps', '3 /oneezy-skills /oneezy:skills'],
  );
});

test('built plugins and linked skills are generated from a source the check already reads, so they are never searched', () => {
  const {flags} = releases();
  const repo = project({
    'skills/group/x/SKILL.md': 'Run /alpha-old.\n',
    'dist/plugins/alpha/skills/x/SKILL.md': 'Run /alpha-old.\n',
    'dist/hermes/alpha/skills/x/SKILL.md': 'Run /alpha-old.\n',
    '.claude/skills/x/SKILL.md': 'Run /alpha-old.\n',
    'dist/notes.md': 'Run /alpha-old.\n',
  });
  const out = report([...flags, '--cache', temp(), repo]);
  assert.deepEqual(
    out.repos[0].findings.map((f) => `${f.file}:${f.line} ${f.match}`),
    ['dist/notes.md:1 /alpha-old', 'skills/group/x/SKILL.md:1 /alpha-old'],
  );
});

test('a release without a skill-changes.json asset falls back to what it dropped from the release before it', () => {
  const {flags} = releases({record: false});
  const out = report([...flags, '--cache', temp()]);
  assert.deepEqual(
    out.stale.map((s) => `${s.plugin}:${s.skill} ${s.kind} ${s.to}`),
    ['alpha:alpha-old removed null', 'alpha:shared moved shared', 'beta:write removed null', 'gone:gone-skill removed null'],
  );
});

test('the session line comes from the names the last online run kept, and says nothing for a clean repository', () => {
  const {flags} = releases();
  const cache = temp();
  const repo = project({'AGENTS.md': AGENTS});
  const clean = project({'README.md': 'Run /alpha-new.\n'});
  assert.equal(check(['--line', '--offline', '--cache', cache, repo]).stdout, '');
  assert.equal(check([...flags, '--line', '--cache', cache]).stdout, '');
  assert.equal(
    check(['--line', '--offline', '--cache', cache, repo]).stdout,
    'warning: project names 7 skills the latest release dropped or renamed (AGENTS.md:2 alpha:alpha-old, renamed); run /oneezy:migrate for this repo\n',
  );
  assert.equal(check(['--line', '--offline', '--cache', cache, clean]).stdout, '');
});

test('a release it cannot read is exit 1 for an agent and one warning line for the session start', () => {
  const missing = pathToFileURL(join(temp(), 'nothing')).href;
  const flags = ['--release-repo', 'owner/library', '--release-base', missing, '--cache', temp()];
  assert.match(check(flags, {status: 1}).stderr, /cannot read the latest release of owner\/library/);
  assert.match(check([...flags, '--line']).stdout, /^warning: skill name check: cannot read the latest release/);
});

test('a library checkout is checked as the release it will be: its renames from git, its removals against the latest release', () => {
  const {flags} = releases();
  const lib = join(temp(), 'tools');
  const pkg = join(lib, 'packages/skills');
  write(join(pkg, 'skills-sync.json'), JSON.stringify({library: {version: '0.3.0'}, plugins: {alpha: {group: 'alpha'}, beta: {source: 'up'}}}));
  write(join(pkg, 'skills-sync.lock.json'), JSON.stringify({sources: {up: {skills: {tdd: {}, shared: {}}}}}));
  write(join(pkg, 'skills/alpha/alpha-new/SKILL.md'), 'new\n');
  write(join(pkg, 'skills/alpha/alpha-keep/SKILL.md'), 'a skill long enough for git to see it move\n'.repeat(4));
  git(dirname(lib), 'init', '-q', lib);
  git(lib, 'add', '-A');
  git(lib, 'commit', '-q', '-m', 'released');
  const released = git(lib, 'rev-parse', 'HEAD');
  git(lib, 'mv', 'packages/skills/skills/alpha/alpha-keep', 'packages/skills/skills/alpha/alpha-kept');
  git(lib, 'rm', '-q', '-r', 'packages/skills/skills/alpha/alpha-new');
  git(lib, 'commit', '-q', '-m', 'rename and drop');
  const repo = project({'AGENTS.md': 'Run /alpha-keep, then /alpha-new.\n'});
  const out = report([...flags, '--cache', temp(), '--library', lib, '--since', released, repo]);
  assert.equal(out.release.tag, 'unreleased 0.3.0');
  assert.deepEqual(out.plugins, {alpha: ['alpha-kept'], beta: ['shared', 'tdd']});
  const stale = out.stale.map((s) => `${s.plugin}:${s.skill} ${s.kind} ${s.to}`);
  assert.ok(stale.includes('alpha:alpha-keep renamed alpha-kept'), stale.join('\n'));
  assert.ok(stale.includes('alpha:alpha-new removed null'), stale.join('\n'));
  assert.ok(stale.includes('alpha:alpha-old removed null'), 'a past rename whose target is gone too is a removal');
  assert.deepEqual(
    out.repos[0].findings.map((f) => `${f.match} ${f.kind} ${f.replacement}`),
    ['/alpha-keep renamed /alpha:alpha-kept', '/alpha-new removed null'],
  );
});

test('a plugin that takes several groups ships the skills of each group', () => {
  const {flags} = releases();
  const lib = join(temp(), 'tools');
  const pkg = join(lib, 'packages/skills');
  write(join(pkg, 'skills-sync.json'), JSON.stringify({library: {version: '0.3.0'}, plugins: {alpha: {group: ['alpha', 'dev']}, beta: {source: 'up'}}}));
  write(join(pkg, 'skills-sync.lock.json'), JSON.stringify({sources: {up: {skills: {tdd: {}, shared: {}}}}}));
  write(join(pkg, 'skills/alpha/alpha-new/SKILL.md'), 'new\n');
  write(join(pkg, 'skills/dev/dev-loop/SKILL.md'), 'loop\n');
  git(dirname(lib), 'init', '-q', lib);
  git(lib, 'add', '-A');
  git(lib, 'commit', '-q', '-m', 'released');
  const out = report([...flags, '--cache', temp(), '--library', lib, '--since', git(lib, 'rev-parse', 'HEAD'), project({'README.md': 'x\n'})]);
  assert.deepEqual(out.plugins, {alpha: ['alpha-new', 'dev-loop'], beta: ['shared', 'tdd']});
});

test('a skill renamed while its group moves to another plugin is renamed from the plugin that released it', () => {
  const base = temp();
  write(join(base, 'releases/latest/download/release.json'), JSON.stringify(releaseJson('release-2', null, 'c2', {alpha: ['alpha-keep', 'dev-loop']})));
  const flags = ['--release-repo', 'owner/library', '--release-base', pathToFileURL(join(base, 'releases')).href];
  const lib = join(temp(), 'tools');
  const pkg = join(lib, 'packages/skills');
  const config = (plugins) => write(join(pkg, 'skills-sync.json'), JSON.stringify({library: {version: '0.3.0'}, plugins}));
  config({alpha: {group: ['alpha', 'dev']}});
  write(join(pkg, 'skills/alpha/alpha-keep/SKILL.md'), 'keep\n');
  write(join(pkg, 'skills/dev/dev-loop/SKILL.md'), 'a skill long enough for git to see it move\n'.repeat(4));
  git(dirname(lib), 'init', '-q', lib);
  git(lib, 'add', '-A');
  git(lib, 'commit', '-q', '-m', 'released');
  const released = git(lib, 'rev-parse', 'HEAD');
  git(lib, 'mv', 'packages/skills/skills/dev/dev-loop', 'packages/skills/skills/dev/loop');
  config({alpha: {group: 'alpha'}, dev: {group: 'dev'}});
  git(lib, 'commit', '-q', '-a', '-m', 'dev is its own plugin');
  const repo = project({'AGENTS.md': 'Run /dev-loop or /alpha:dev-loop.\n'});
  const out = report([...flags, '--cache', temp(), '--library', lib, '--since', released, repo]);
  assert.deepEqual(out.plugins, {alpha: ['alpha-keep'], dev: ['loop']});
  assert.deepEqual(out.stale.map((s) => `${s.plugin}:${s.skill} ${s.kind} ${s.toPlugin}:${s.to}`), ['alpha:dev-loop renamed dev:loop']);
  assert.deepEqual(
    out.repos[0].findings.map((f) => `${f.match} ${f.replacement}`),
    ['alpha:dev-loop dev:loop', '/dev-loop /dev:loop'],
  );
});

test('the release repository comes from the plugin this script was installed with', () => {
  const plugin = temp();
  write(join(plugin, '.claude-plugin/plugin.json'), JSON.stringify({repository: 'https://github.com/owner/library'}));
  const script = join(plugin, 'skills/migrate/scripts/check.ts');
  write(script, readFileSync(CHECK, 'utf8'));
  const r = spawnSync(process.execPath, [script, '--release-base', pathToFileURL(join(plugin, 'none')).href, '--cache', temp()], {encoding: 'utf8'});
  assert.equal(r.status, 1);
  assert.match(r.stderr, /cannot read the latest release of owner\/library/);
});

/**
 * A GitHub account as the check sees it: GitHub's answers as files (`--gh-files`), and bare repositories in a folder.
 * An organization owns each repository under firm/; another account owns each under them/, and this one collaborates.
 * A repository with no branches is empty, and one named idle was last pushed to years ago. The list also holds the
 * release repository, an archive and a fork; `pulls` gives a repository's open pull requests.
 */
function account(repos, {pulls = {}} = {}) {
  const dir = temp();
  Object.entries(repos).forEach(([name, branches], i) => {
    const bare = join(dir, 'github', `${name}.git`);
    if (!branches.length) return git(dir, 'init', '-q', '--bare', bare);
    const work = join(dir, 'work', String(i));
    write(join(work, 'docs/a.md'), 'Run /alpha-old.\n');
    write(join(work, 'tool.bin'), 'Run /alpha-old.\n');
    git(dirname(work), 'init', '-q', '-b', branches[0], work);
    git(work, 'add', '-A');
    git(work, 'commit', '-q', '-m', 'one');
    for (const branch of branches.slice(1)) {
      git(work, 'checkout', '-q', '-b', branch);
      write(join(work, 'README.md'), `On ${branch}: gone-skill.\n`);
      git(work, 'add', '-A');
      git(work, 'commit', '-q', '-m', branch);
    }
    git(dir, 'clone', '-q', '--bare', work, bare);
  });
  const reached = (full_name) => ({
    full_name,
    archived: false,
    fork: false,
    pushed_at: full_name.endsWith('/idle') ? '2020-01-01T00:00:00Z' : new Date().toISOString(),
    owner: {type: full_name.startsWith('firm/') ? 'Organization' : 'User'},
    permissions: {admin: !full_name.startsWith('them/')},
  });
  const gh = join(dir, 'gh');
  write(join(gh, 'user/repos.json'), JSON.stringify([...Object.keys(repos).map(reached), reached('owner/library'), {...reached('acme/old'), archived: true}, {...reached('acme/theirs'), fork: true}]));
  for (const name of ['acme/here', 'them/work']) write(join(gh, `repos/${name}.json`), JSON.stringify(reached(name)));
  for (const [name, list] of Object.entries(pulls)) write(join(gh, `repos/${name}/pulls.json`), JSON.stringify(list));
  return {gh, github: pathToFileURL(join(dir, 'github')).href};
}

/** A checkout of a repository on GitHub whose last fetch saw a `dev` branch. */
function checkout(repo) {
  const dir = project({'AGENTS.md': 'Run /alpha-old.\n'});
  git(dir, 'remote', 'add', 'origin', `https://github.com/${repo}.git`);
  git(dir, 'update-ref', 'refs/remotes/origin/dev', 'HEAD');
  return dir;
}

test('--owned checks the integration branch of every other active repository the account reaches, from a Markdown-only clone', () => {
  const {flags} = releases();
  const migrating = {html_url: 'https://github.com/acme/app/pull/7', head: {ref: 'docs/migrate-release-2'}};
  const {gh, github} = account(
    {
      'acme/app': ['main', 'dev'],
      'firm/shop': ['main', 'dev', 'next'],
      'acme/site': ['trunk'],
      'acme/here': ['main'],
      'them/client': ['main', 'dev'],
      'acme/empty': [],
      'acme/dotted.': ['main'],
      'acme/idle': ['main'],
    },
    {pulls: {'acme/app': [{html_url: 'https://github.com/acme/app/pull/6', head: {ref: 'feat/6-other'}}, migrating], 'acme/site': []}},
  );
  const owned = ['--cache', temp(), '--git-base', github, '--gh-files', gh, '--owned'];
  const out = report([...flags, ...owned, checkout('acme/here'), checkout('them/work')]);
  const {pushedSince, ...counts} = out.owned;
  assert.match(pushedSince, /^\d{4}-\d{2}-\d{2}$/);
  assert.deepEqual(counts, {repos: 5, idle: 1, empty: 1});
  const repos = out.repos.map((r) => [r.origin, r.base, r.affiliation, r.inReview, r.error, r.findings.map((f) => `${f.file}:${f.line} ${f.match}`)]);
  assert.deepEqual(repos, [
    ['acme/here', 'dev', 'owner', undefined, undefined, ['AGENTS.md:1 /alpha-old']],
    ['them/work', 'dev', 'collaborator', undefined, undefined, ['AGENTS.md:1 /alpha-old']],
    ['acme/app', 'dev', 'owner', migrating.html_url, undefined, ['README.md:1 gone-skill', 'docs/a.md:1 /alpha-old']],
    ['acme/dotted.', 'main', 'owner', undefined, undefined, ['docs/a.md:1 /alpha-old']],
    ['acme/site', 'trunk', 'owner', undefined, undefined, ['docs/a.md:1 /alpha-old']],
    ['firm/shop', 'next', 'organization', undefined, undefined, ['README.md:1 gone-skill', 'docs/a.md:1 /alpha-old']],
    ['them/client', 'dev', 'collaborator', undefined, undefined, ['README.md:1 gone-skill', 'docs/a.md:1 /alpha-old']],
  ]);
  assert.match(out.repos.find((r) => r.origin === 'acme/dotted.').path, /dotted%2E$/);

  const every = report([...flags, ...owned, '--active', '0']);
  assert.deepEqual(every.owned, {repos: 7, pushedSince: null, idle: 0, empty: 1});
  assert.ok(every.repos.some((r) => r.origin === 'acme/idle' && !r.error));
});

test('--owned with no account listing still checks the repositories named, and says why the rest went unchecked', () => {
  const {flags} = releases();
  const repo = project({'AGENTS.md': 'Run /alpha-old.\n'});
  const out = report([...flags, '--cache', temp(), '--gh-files', temp(), '--owned', repo]);
  assert.equal(out.owned.repos, 0);
  assert.match(out.owned.error, /^cannot list the GitHub account's repositories: /);
  assert.deepEqual(out.repos.map((x) => x.findings.length), [1]);
});

/** The plugin ids and third-party skill names the library config and lock declare: what a hand-made list would repeat. */
function libraryNames() {
  const config = JSON.parse(readFileSync(join(root, 'skills-sync.json'), 'utf8'));
  const lock = JSON.parse(readFileSync(join(root, 'skills-sync.lock.json'), 'utf8'));
  const own = new Set(Object.values(config.plugins).flatMap((p) => (p.group ? [p.group].flat() : [])));
  const plugins = Object.keys(config.plugins).filter((id) => !own.has(id));
  const skills = Object.values(lock.sources).flatMap((s) => Object.keys(s.skills));
  return {plugins, skills};
}

test('the check, migrate and the session start derive plugins, skills and repositories; none is written out by hand', () => {
  const {plugins, skills} = libraryNames();
  const files = [
    'skills/oneezy/migrate/SKILL.md',
    'skills/oneezy/migrate/scripts/check.ts',
    'skills/oneezy/skills/scripts/start.sh',
    'skills/oneezy/skills/scripts/branches.sh',
    'skills/oneezy/git/references/release.md',
    'skills/oneezy/status/references/skills-sync.md',
    'scripts/release-ready.ts',
  ];
  for (const file of files) {
    const text = readFileSync(join(root, file), 'utf8');
    // Case matters: a plugin id is lowercase, and "Matt 1.3.1" is the source's name as Justin says it.
    for (const plugin of plugins) assert.doesNotMatch(text, new RegExp(`(?<![\\w-])${plugin}(?![\\w-])`), `${file} names the ${plugin} plugin`);
    for (const skill of skills.filter((s) => s.includes('-')))
      assert.doesNotMatch(text, new RegExp(`(?<![\\w-])${skill}(?![\\w-])`), `${file} names the third-party skill ${skill}`);
    for (const skill of skills.filter((s) => !s.includes('-')))
      assert.doesNotMatch(text, new RegExp(`[/$]${skill}(?![\\w-])`), `${file} names the third-party skill /${skill}`);
  }
  // `dev` is also the integration branch the check reads, so a quoted "dev" there is no plugin
  const ids = Object.keys(JSON.parse(readFileSync(join(root, 'skills-sync.json'), 'utf8')).plugins).filter((id) => id !== 'dev');
  for (const file of ['skills/oneezy/migrate/scripts/check.ts', 'scripts/release-ready.ts']) {
    const text = readFileSync(join(root, file), 'utf8');
    for (const id of ids) assert.doesNotMatch(text, new RegExp(`["'\`]${id}["'\`]`), `${file} names the ${id} plugin, own or not`);
  }
  const migrate = readFileSync(join(root, 'skills/oneezy/migrate/SKILL.md'), 'utf8');
  assert.doesNotMatch(migrate, /\b[\w.-]+\/[\w.-]+\b.*\|/, 'migrate keeps no table of repositories');
  assert.doesNotMatch(migrate, /oneezy\/(brain|ai-workflow)|tridentcubed/i, 'migrate names no repository of Justin\'s');
});
