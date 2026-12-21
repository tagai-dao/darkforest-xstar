"""Sample Chrome renderer RSS, including its WebAssembly memory, during the benchmark."""
import argparse
import json
import subprocess
import time
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("profile")
parser.add_argument("result", type=Path)
args = parser.parse_args()

def renderer_rss_kib():
    processes = [line.split(None, 3) for line in subprocess.check_output(
        ["ps", "-axo", "pid=,ppid=,rss=,command="], text=True
    ).splitlines()]
    browsers = {pid for pid, _, _, cmd in processes if f"--user-data-dir={args.profile}" in cmd and "--type=" not in cmd and "Chrome" in cmd}
    return sum(int(rss) for _, ppid, rss, cmd in processes if ppid in browsers and "--type=renderer" in cmd)

baseline = renderer_rss_kib()
if not baseline:
    raise SystemExit("No Chrome renderer found for this profile")
peak = baseline
samples = 0
deadline = time.monotonic() + 120
while not args.result.exists() and time.monotonic() < deadline:
    peak = max(peak, renderer_rss_kib())
    samples += 1
    time.sleep(0.04)
print(json.dumps({"baselineRendererKiB": baseline, "peakRendererKiB": peak, "samples": samples}))
if not args.result.exists():
    raise SystemExit("Browser benchmark did not finish")
