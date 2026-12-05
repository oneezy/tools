import shutil
import unittest
from pathlib import Path

from fixture import EngineTest, wt


def head(directory, ref='HEAD'):
    return wt.git(directory, 'rev-parse', ref).stdout.strip()


class WorktreeTests(EngineTest):
    def commit(self, directory, text, message):
        (Path(directory) / 'tracked.txt').write_text(text)
        wt.git(directory, 'add', 'tracked.txt')
        wt.git(directory, 'commit', '-m', message)

    def test_new_task_is_cut_from_dev_and_its_plan_changes_nothing(self):
        self.commit(self.project, 'baseline', 'baseline')
        (self.project / 'tracked.txt').write_text('uncommitted work')
        refs = wt.git(self.project, 'show-ref').stdout
        plan = self.run_manager('start', '--task', 'first-task', '--plan')[0]
        self.assertEqual((plan['Mode'], plan['Workspace']['Base']), ('new', 'dev'))
        self.assertFalse(Path(plan['WorkingDirectory']).exists())
        self.assertEqual(wt.git(self.project, 'show-ref').stdout, refs)
        first = self.run_manager('start', '--task', 'first-task')[0]
        self.assertEqual(head(first['WorkingDirectory']), head(self.project, 'dev'))
        self.assertEqual((self.project / 'tracked.txt').read_text(), 'uncommitted work')
        self.assertEqual(self.state()['Sessions'][first['SessionId']]['Branch'], first['Branch'])
        self.run_manager('stop')
        again = self.run_manager('start')[0]
        self.assertEqual((again['SessionId'], again['WorkingDirectory']), (first['SessionId'], first['WorkingDirectory']))
        self.assertIn('--resume', self.data()['LastArguments'])

    def test_named_tasks_get_their_own_branch_and_folder_and_names_reuse_them(self):
        a = self.run_manager('start', '--task', 'ticket-41')[0]
        b = self.run_manager('start', '--task', 'ticket-42')[0]
        for field in ('Branch', 'WorkingDirectory', 'SessionId'):
            self.assertNotEqual(a[field], b[field])
        again = self.run_manager('start', '--task', 'ticket-41')[0]
        self.assertEqual(again['SessionId'], a['SessionId'])
        self.assertEqual(self.data()['Starts'], 2)

    def test_stale_registered_worktree_gets_one_replacement_and_keeps_the_old_one(self):
        first = self.run_manager('start', '--task', 'ticket-44')[0]
        self.run_manager('stop')
        parked = Path(first['WorkingDirectory'] + '-parked')
        shutil.move(first['WorkingDirectory'], parked)
        replacement = self.run_manager('start', '--task', 'ticket-44')[0]
        self.assertNotEqual(replacement['SessionId'], first['SessionId'])
        self.assertNotEqual(replacement['Branch'], first['Branch'])
        self.assertEqual(self.state()['Sessions'][first['SessionId']]['ReplacedBy'], replacement['SessionId'])
        self.assertTrue(parked.exists())
        self.assertTrue(wt.exists(self.project, f"refs/heads/{first['Branch']}"))
        self.assertTrue(list((self.config / 'projects').glob(f"*/{first['SessionId']}.jsonl")))
        again = self.run_manager('resume', '--session-id', first['SessionId'])[0]
        self.assertEqual(again['SessionId'], replacement['SessionId'])
        self.assertEqual(self.data()['Starts'], 2)

    def test_existing_branch_is_checked_out_as_is_and_stays_with_its_task(self):
        wt.git(self.project, 'branch', 'feature/existing')
        first = self.run_manager('start', '--task', 'ticket-45', '--branch', 'feature/existing')[0]
        self.assertEqual(first['Branch'], 'feature/existing')
        self.assertEqual(head(first['WorkingDirectory']), head(self.project, 'feature/existing'))
        for args in (('--branch', 'feature/existing'), ('--task', 'ticket-45')):
            self.assertEqual(self.run_manager('start', *args)[0]['SessionId'], first['SessionId'])
        self.assertEqual(self.data()['Starts'], 1)
        with self.assertRaisesRegex(ValueError, 'already uses another branch'):
            self.run_manager('start', '--task', 'ticket-45', '--branch', 'feature/different')

    def test_origin_is_fetched_dev_fast_forwards_and_dirty_dev_is_refused(self):
        self.commit(self.project, 'baseline', 'baseline')
        upstream = Path(self.temp.name) / 'upstream'
        wt.git(self.temp.name, 'clone', str(self.project), str(upstream))
        wt.git(upstream, 'config', 'user.name', 'Fixture')
        wt.git(upstream, 'config', 'user.email', 'fixture@example.invalid')
        wt.git(self.project, 'remote', 'add', 'origin', str(upstream))
        wt.git(self.project, 'fetch', 'origin')
        self.commit(upstream, 'upstream change', 'advance dev')
        wt.git(upstream, 'branch', 'feature/remote')
        expected = head(upstream)
        first = self.run_manager('start', '--task', 'updated-dev')[0]
        self.assertEqual((head(self.project, 'dev'), head(first['WorkingDirectory'])), (expected, expected))
        remote = self.run_manager('start', '--task', 'remote-ticket', '--branch', 'feature/remote')[0]
        self.assertEqual((remote['Branch'], head(remote['WorkingDirectory'])), ('feature/remote', expected))
        self.commit(upstream, 'another upstream change', 'advance dev again')
        (self.project / 'tracked.txt').write_text('dirty local work')
        with self.assertRaisesRegex(ValueError, 'uncommitted changes'):
            self.run_manager('start', '--task', 'dirty-dev')
        self.assertEqual((self.project / 'tracked.txt').read_text(), 'dirty local work')

    def test_new_repository_bootstraps_dev_without_changing_main(self):
        wt.git(self.project, 'branch', '-m', 'main')
        main = head(self.project, 'main')
        row = self.run_manager('start', '--task', 'first-task')[0]
        self.assertEqual(wt.git(self.project, 'branch', '--show-current').stdout.strip(), 'main')
        self.assertEqual(head(self.project, 'main'), main)
        self.assertEqual((head(self.project, 'dev'), head(row['WorkingDirectory'])), (main, main))

    def test_lost_state_finds_the_running_task_again_without_adopting_it(self):
        first = self.run_manager('start', '--task', 'ticket-found')[0]
        self.state_file.rename(self.root / 'prior-state.json')
        found = self.run_manager('start', '--task', 'ticket-found', '--branch', first['Branch'])[0]
        again = self.run_manager('start', '--task', 'ticket-found')[0]
        self.assertEqual((found['SessionId'], again['SessionId']), (first['SessionId'], first['SessionId']))
        self.assertEqual(self.data()['Starts'], 1)
        self.assertEqual(self.state()['Sessions'][first['SessionId']]['Ownership'], 'unmanaged')


if __name__ == '__main__':
    unittest.main()
