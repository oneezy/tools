import json
from pathlib import Path
import sys
import tempfile
import unittest

REPO = Path(__file__).resolve().parents[3]
SCRIPTS = REPO / 'packages' / 'skills' / 'skills' / 'oneezy' / 'oneezy-remote' / 'scripts'
sys.path.insert(0, str(SCRIPTS))
import remote_sessions as rs
import task_worktrees as wt

ENGINE = SCRIPTS / 'remote_sessions.py'
LAUNCHER = SCRIPTS / 'remote-control.sh'
GIT_BASH = REPO / 'scripts' / 'git-bash.mjs'
FAKE = Path(__file__).with_name('fake_claude.py')


class EngineTest(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory(prefix="remote test's ")
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name) / 'projects'
        self.project = self.root / 'brain'
        self.project.mkdir(parents=True)
        self.config = Path(self.temp.name) / 'config'
        self.config.mkdir()
        self.native = self.config / 'fake-native.json'
        self.native.write_text(json.dumps(dict(Agents=[], Starts=0, Stops=0, Mode='normal')))
        self.state_file = self.root / '.remote-sessions.json'
        wt.git(self.project, 'init', '-b', 'dev')
        wt.git(self.project, 'config', 'user.name', 'Fixture')
        wt.git(self.project, 'config', 'user.email', 'fixture@example.invalid')
        (self.project / '.gitignore').write_text('.claude/worktrees/\n')
        wt.git(self.project, 'add', '.')
        wt.git(self.project, 'commit', '-m', 'fixture')

    def options(self, *args):
        return rs.parser().parse_args([*args, '--root', str(self.root), '--config', str(self.config), '--claude', str(FAKE), '--only', 'brain'])

    def run_manager(self, *args):
        return rs.Manager(self.options(*args)).execute()

    def data(self):
        return json.loads(self.native.read_text())

    def change(self, **fields):
        data = self.data()
        data.update(fields)
        self.native.write_text(json.dumps(data))

    def state(self):
        return rs.read_json(self.state_file)

    def new(self, name='fix-login'):
        return self.run_manager('start', '--task', name, '--issue', '2')[0]
