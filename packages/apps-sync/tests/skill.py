"""Where the oneezy-apps skill keeps the engine these tests cover, and the shell that runs its launcher."""
from functools import cache
import os
from pathlib import Path
import shutil
import subprocess
import sys

REPO = Path(__file__).resolve().parents[3]
SCRIPTS = REPO / "packages/skills/skills/oneezy/oneezy-apps/scripts"
sys.path.insert(0, str(SCRIPTS))


@cache
def bash():
    """Git Bash by full path on Windows, as the repo's scripts/git-bash.mjs finds it; bash elsewhere, without Node."""
    if os.name != "nt":
        return shutil.which("bash")
    script = "import(process.argv[1]).then((m) => console.log(m.findBash() ?? ''))"
    url = (REPO / "scripts/git-bash.mjs").as_uri()
    found = subprocess.run(["node", "-e", script, url], capture_output=True, text=True, check=True).stdout.strip()
    if not found or not shutil.which(found):
        raise RuntimeError("No bash found (Git Bash on Windows): " + found)
    return shutil.which(found)
