import json
import unittest

from fixture import EngineTest, wt

ID = '11111111-2222-4333-8444-555555555555'
OTHER = 'aaaaaaaa-bbbb-4ccc-8ddd-eeeeeeeeeeee'


class SavedConversationTests(EngineTest):
    def setUp(self):
        super().setUp()
        self.tree = self.project / '.claude' / 'worktrees' / "task's worktree"
        self.tree.mkdir(parents=True)
        (self.tree / '.git').write_text('gitdir: fixture')
        history = self.config / 'projects' / 'saved-worktree' / f'{ID}.jsonl'
        history.parent.mkdir(parents=True)
        history.write_text(json.dumps(dict(type='user', sessionId=ID, cwd=str(self.tree), timestamp='2026-09-23T12:00:00Z')))

    def agent(self, **fields):
        return dict(sessionId=ID, cwd=str(self.tree), **fields)

    def assert_untouched(self):
        self.assertEqual((self.data()['Starts'], self.data()['Stops']), (0, 0))
        self.assertFalse(self.state_file.exists())

    def test_resume_plan_keeps_conversation_and_folder(self):
        plan = self.run_manager('resume', '--session-id', ID, '--plan')[0]
        self.assertEqual(plan['WorkingDirectory'], str(self.tree))
        args = plan['Arguments']
        self.assertEqual(args[args.index('--resume') + 1], ID)
        self.assertNotIn('--worktree', args)
        self.assertNotIn('--spawn', args)
        self.assert_untouched()

    def test_resume_once_then_restart_without_option_overrides(self):
        self.run_manager('resume', '--session-id', ID)
        data = self.data()
        self.assertEqual((data['Starts'], data['Agents'][0]['sessionId']), (1, ID))
        self.assertTrue(wt.same(data['LastDirectory'], self.tree))
        self.assertIn('--remote-control', data['LastArguments'])
        self.run_manager('start')
        self.assertEqual(self.data()['Starts'], 1)
        self.run_manager('stop')
        self.run_manager('stop')
        self.assertEqual(self.data()['Stops'], 1)
        self.run_manager('start')
        data = self.data()
        self.assertEqual(data['Starts'], 2)
        self.assertEqual([a['sessionId'] for a in data['Agents']], [ID])
        self.assertEqual(data['LastArguments'], ['--bg', '--resume', ID])

    def test_stopped_background_record_resumes_without_option_overrides(self):
        self.change(Agents=[self.agent(id=ID[:8], kind='background', state='stopped', pid=None, startedAt='prior-run')])
        self.run_manager('resume', '--session-id', ID)
        data = self.data()
        self.assertEqual([a['sessionId'] for a in data['Agents']], [ID])
        self.assertEqual(data['LastArguments'], ['--bg', '--resume', ID])

    def test_external_interactive_session_is_reported_never_adopted_or_stopped(self):
        self.change(Agents=[
            dict(id=OTHER[:8], sessionId=OTHER, kind='background', state='stopped', cwd=str(self.tree), startedAt='prior-run'),
            self.agent(kind='interactive', status='idle', pid=7777, startedAt='external', name='Existing interactive session'),
        ])
        rows = self.run_manager('status')
        self.assertEqual(len(rows), 1)
        self.assertTrue(rows[0]['Running'])
        self.assertEqual(rows[0]['State'], 'idle')
        self.assertFalse(rows[0]['Managed'])
        self.assertIsNone(rows[0]['AgentId'])
        self.run_manager('resume', '--session-id', ID)
        with self.assertRaisesRegex(ValueError, 'No matching managed sessions'):
            self.run_manager('stop')
        self.assert_untouched()

    def test_other_conversation_in_the_folder_blocks_a_duplicate(self):
        self.change(Agents=[dict(sessionId=OTHER, kind='interactive', status='idle', cwd=str(self.tree), pid=7777, startedAt='external')])
        row = self.run_manager('resume', '--session-id', ID)[0]
        self.assertEqual(row['SessionId'], OTHER)
        self.assertIn('already running', row['Result'])
        self.assert_untouched()

    def test_unknown_or_invalid_session_id_never_creates_a_replacement(self):
        for id in ('not-a-uuid', OTHER):
            with self.assertRaisesRegex(ValueError, 'not found'):
                self.run_manager('resume', '--session-id', id)
        self.assert_untouched()

    def test_status_and_plan_leave_existing_state_untouched(self):
        self.run_manager('start')
        before = (self.state_file.read_bytes(), self.state_file.stat().st_mtime_ns)
        self.run_manager('status')
        self.run_manager('resume', '--session-id', ID, '--plan')
        self.assertEqual((self.state_file.read_bytes(), self.state_file.stat().st_mtime_ns), before)
        self.assertEqual((self.data()['Starts'], self.data()['Stops']), (1, 0))

    def test_missing_transcript_keeps_a_running_managed_session_visible(self):
        self.run_manager('start')
        for file in (self.config / 'projects').glob(f'*/{ID}.jsonl'):
            file.rename(file.with_suffix('.parked'))
        rows = self.run_manager('status')
        self.assertEqual([r['SessionId'] for r in rows], [ID])
        self.assertTrue(rows[0]['Running'])
        self.assertTrue(rows[0]['Managed'])
        self.assertFalse(rows[0]['Available'])
        self.assertEqual(self.data()['Stops'], 0)

    def test_failed_or_misplaced_launch_keeps_ownership_pending_and_refuses_stop(self):
        for mode in ('launch-failure', 'wrong-directory'):
            with self.subTest(mode):
                self.state_file.unlink(missing_ok=True)
                self.change(Mode=mode, Agents=[])
                with self.assertRaises(RuntimeError):
                    self.run_manager('start')
                self.assertEqual(self.state()['Sessions'][ID]['Ownership'], 'pending')
                with self.assertRaisesRegex(ValueError, 'uncertain ownership'):
                    self.run_manager('stop')
                self.assertEqual(self.data()['Stops'], 0)

    def test_stop_that_leaves_the_session_running_fails(self):
        self.run_manager('start')
        self.change(Mode='stop-no-effect')
        with self.assertRaisesRegex(RuntimeError, 'still reports'):
            self.run_manager('stop')


if __name__ == '__main__':
    unittest.main()
