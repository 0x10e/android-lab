# Kept for old instructions: the build itself is build-vsix.js.
import subprocess
import sys
from pathlib import Path

sys.exit(subprocess.call(["node", str(Path(__file__).with_name("build-vsix.js"))]))
