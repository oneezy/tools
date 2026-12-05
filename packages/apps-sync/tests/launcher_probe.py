"""Run the desktop shortcut's command, the launcher with --pause, in the caller's terminal."""
import subprocess
import sys
import skill

sys.exit(subprocess.run([skill.bash(), str(skill.SCRIPTS / "apps.sh"), "--pause", *sys.argv[1:]]).returncode)
