"""The shell launcher and the Windows installer runner. Fixture engines and mocked installers only."""
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import time
import unittest
from unittest.mock import patch

import skill
import updater_inventory as inv
import windows_installer as installer

FIXTURE_ENGINE = """import json, sys
print("fixture startup failure")
print(json.dumps({"args": sys.argv[1:], "prefix": sys.prefix}))
sys.exit(17)
"""


class LauncherTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory(prefix="updater launcher ")
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)
        self.state = self.root / "state home"
        self.state.mkdir()
        self.env = dict(os.environ, LOCALAPPDATA=str(self.state), XDG_STATE_HOME=str(self.state))

    def fixture(self):
        folder = self.root / "skill scripts"
        folder.mkdir()
        shutil.copyfile(skill.SCRIPTS / "apps.sh", folder / "apps.sh")
        (folder / "software_manager.py").write_text(FIXTURE_ENGINE)
        return folder / "apps.sh"

    def launch(self, launcher, *args, env=None):
        return subprocess.run([skill.bash(), str(launcher), *args], input="\n", text=True,
                              capture_output=True, env=env or self.env, timeout=120)

    def reported(self, result):
        return json.loads(next(line for line in result.stdout.splitlines() if line.startswith("{")))

    def test_failure_exit_code_arguments_and_pause_stay_visible(self):
        result = self.launch(self.fixture(), "--pause", "--mode", "check", "--only", "codex,claude")
        self.assertEqual(result.returncode, 17)
        self.assertIn("fixture startup failure", result.stdout)
        self.assertIn("App Sync exited with code 17.", result.stdout)
        self.assertIn("Press Enter to close", result.stdout)
        self.assertEqual(self.reported(result)["args"], ["--mode", "check", "--only", "codex,claude", "--plain"])
        self.assertIn("numbered-menu fallback", result.stderr)

    def test_without_pause_the_launcher_exits_at_once(self):
        result = self.launch(self.fixture(), "--mode", "check")
        self.assertEqual(result.returncode, 17)
        self.assertNotIn("Press Enter", result.stdout)

    def test_environment_python_is_preferred_without_fallback(self):
        venv = self.state / "oneezy-apps" / ".venv"
        subprocess.run([sys.executable, "-m", "venv", "--without-pip", str(venv)], check=True, timeout=120)
        result = self.launch(self.fixture(), "--mode", "check")
        self.assertEqual(result.returncode, 17)
        reported = self.reported(result)
        self.assertEqual(Path(reported["prefix"]).resolve(), venv.resolve())
        self.assertNotIn("--plain", reported["args"])
        self.assertNotIn("fallback", result.stderr)

    def test_missing_python_stays_visible_without_installing(self):
        empty = self.root / "empty path"
        empty.mkdir()
        result = self.launch(self.fixture(), "--pause", env=dict(self.env, PATH=str(empty)))
        self.assertEqual(result.returncode, 1)
        self.assertIn("Python is unavailable", result.stderr)
        self.assertIn("Press Enter to close", result.stdout)
        self.assertFalse((self.state / "oneezy-apps").exists())

    def test_real_launcher_limits_local_inventory_and_keeps_failures(self):
        launcher = skill.SCRIPTS / "apps.sh"
        env = None if inv.WINDOWS else self.env
        result = self.launch(launcher, "--mode", "check", "--target", inv.HOST, "--only", "codex", "--json", env=env)
        self.assertEqual(result.returncode, 0, result.stderr)
        rows = [row for row in json.loads(result.stdout)["rows"] if row["host"] == inv.HOST]
        self.assertEqual([row["id"] for row in rows], ["codex"])
        self.assertIsNone(rows[0]["release"])
        self.assertNotEqual(rows[0]["status"], "Current")
        failed = self.launch(launcher, "--mode", "check", "--only", "deliberately-unknown", env=env)
        self.assertNotEqual(failed.returncode, 0)


class InstallerTests(unittest.TestCase):
    def run_main(self, *args, started=None, subject=None):
        with tempfile.TemporaryDirectory() as directory:
            result = Path(directory) / "result.json"
            start = started or (lambda program, parameters: 0)
            with patch.object(installer, "start", side_effect=start) as starter, \
                 patch.object(installer, "signer_subject", return_value=subject):
                code = installer.main(["--result", str(result), *args])
            return code, json.loads(result.read_text(encoding="utf-8")), starter

    def test_exit_codes_preserve_restart_and_cancel_flags(self):
        for exit_code in (0, 3010, 1602, 5, 1641):
            with self.subTest(code=exit_code):
                calls = []
                code, outcome, _ = self.run_main("--installer", "fake.msi",
                                                 started=lambda p, a, c=exit_code: calls.append((p, a)) or c)
                self.assertTrue(calls[0][0].lower().endswith("msiexec.exe"))
                self.assertEqual(calls[0][1], '/i "fake.msi" /norestart')
                self.assertEqual(outcome["exit_code"], exit_code)
                self.assertEqual(outcome["restart_required"], exit_code in (3010, 1641))
                self.assertEqual(outcome["cancelled"], exit_code == 1602)
                self.assertEqual(outcome["error"] is None, exit_code in (0, 3010))
                self.assertEqual(code, 0 if exit_code in (0, 3010) else 1)
        self.assertIn("no-restart policy", self.run_main("--installer", "fake.msi", started=lambda p, a: 1641)[1]["error"])

    def test_invalid_or_other_signature_never_starts_installer(self):
        for subject in (None, "CN=Someone Else"):
            with self.subTest(subject=subject):
                code, outcome, starter = self.run_main("--installer", "fake.exe", "--signer", "Vendor", subject=subject)
                self.assertEqual(code, 1)
                self.assertIn("signature", outcome["error"])
                starter.assert_not_called()

    def test_matching_signer_starts_exe_with_catalog_flags(self):
        code, outcome, starter = self.run_main("--installer", "fake.exe", "--signer", "vendor",
                                               "--arguments", '["/NORESTART", "/S"]', subject='CN="Vendor, Inc.", C=US')
        self.assertEqual(code, 0)
        starter.assert_called_once_with("fake.exe", "/NORESTART /S")

    def test_declined_elevation_is_cancelled(self):
        def declined(program, parameters):
            raise installer.Declined("Elevation was declined; the installer did not start.")
        code, outcome, _ = self.run_main("--installer", "fake.exe", started=declined)
        self.assertEqual(code, 1)
        self.assertTrue(outcome["cancelled"])
        self.assertIsNone(outcome["exit_code"])

    def test_elevation_is_retried_only_when_windows_requires_it(self):
        required = OSError("The requested operation requires elevation")
        required.winerror = 740
        with patch.object(installer.subprocess, "Popen", side_effect=required), \
             patch.object(installer, "start_elevated", return_value=99) as elevated, \
             patch.object(installer, "wait_tree", return_value=0) as wait:
            self.assertEqual(installer.start("setup.exe", "/S"), 0)
        elevated.assert_called_once_with("setup.exe", "/S")
        wait.assert_called_once_with(99, close=True)
        missing = OSError("not found")
        missing.winerror = 2
        with patch.object(installer.subprocess, "Popen", side_effect=missing), \
             patch.object(installer, "start_elevated") as elevated:
            with self.assertRaises(OSError):
                installer.start("setup.exe", "")
        elevated.assert_not_called()


@unittest.skipUnless(os.name == "nt", "Windows API calls; only Windows CI proves them")
class WindowsApiTests(unittest.TestCase):
    def test_unsigned_file_has_no_valid_signer(self):
        with tempfile.TemporaryDirectory() as directory:
            fake = Path(directory) / "fake.exe"
            fake.write_bytes(b"MZ not really an installer")
            self.assertIsNone(installer.signer_subject(fake))

    def test_signed_python_reports_its_signer(self):
        subject = installer.signer_subject(Path(sys.base_prefix) / "python.exe")
        self.assertTrue(subject and subject.startswith("CN="), subject)

    def test_start_returns_the_exit_code(self):
        self.assertEqual(installer.start(sys.executable, subprocess.list2cmdline(["-c", "raise SystemExit(3)"])), 3)

    def test_start_waits_for_processes_the_installer_started(self):
        child = "import subprocess, sys; subprocess.Popen([sys.executable, '-c', 'import time; time.sleep(3)'])"
        began = time.monotonic()
        self.assertEqual(installer.start(sys.executable, subprocess.list2cmdline(["-c", child])), 0)
        self.assertGreaterEqual(time.monotonic() - began, 2.5)


if __name__ == "__main__":
    unittest.main()
