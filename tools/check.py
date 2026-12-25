"""Checks one part of the app: python -I tools/check.py <letters|words|...|world>. Exit 0 = all fine. Two browser runs at a time.
Steps: types, unit tests, build (retried), browser tests (retried when the server fails to start).
Report headers: '## ... FAILED' = your code; '## INFRASTRUCTURE PROBLEM (not your code)'; '## BLOCKED by another island'."""
import os, re, subprocess, sys, threading, time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
WEB = ROOT / "web"
part = sys.argv[1]
out = []
RUN = os.getpid()
BLOCK_WAIT = 180  # seconds to wait for another island's compile error to be fixed


def run(name, cmd, keep=None, tail=6000, env=None, report=True, timeout=900):
    try:
        p = subprocess.run(cmd, cwd=WEB, shell=True, capture_output=True, text=True, encoding="utf-8", errors="replace",
                           timeout=timeout, env={**os.environ, **(env or {})})
        rc, text = p.returncode, p.stdout + p.stderr
    except subprocess.TimeoutExpired as e:
        rc, text = 1, f"timed out after {timeout}s\n" + str(e.stdout or "")[-2000:]
    text = re.sub(r"\x1b\[[0-9;]*m", "", text)
    bad = rc != 0
    if keep:
        text = "\n".join(line for line in text.splitlines() if keep in line.replace("\\", "/"))
        bad = bool(text)
    if bad and report:
        out.append(f"## {name} FAILED\n{text[-tail:]}")
    return (not bad) if report else (not bad, text)


def slot():
    folder = ROOT / "tools/.cache/slots"
    folder.mkdir(parents=True, exist_ok=True)
    while True:
        for i in (1, 2):
            f = folder / str(i)
            if f.exists() and time.time() - f.stat().st_mtime > 1000:
                f.unlink()
            try:
                os.close(os.open(f, os.O_CREAT | os.O_EXCL))
                return f
            except FileExistsError:
                pass
        time.sleep(3)


def keep_slot(f, stop):
    while not stop.wait(30):
        try:
            os.utime(f)
        except OSError:
            pass


SRC = re.compile(r"(src/[\w./\-\[\]@]+\.(?:tsx?|jsx?|css|json|svg))", re.I)


def build_files(text):
    return [m.group(1) for m in SRC.finditer(text.replace("\\", "/"))]


def build_ok(here):
    """Builds into .e2e/<pid>. Returns True, or False after appending the right report."""
    cmd = f"npx vite build --outDir .e2e/{RUN} --emptyOutDir --bypass-lock"
    infra = None
    t0 = time.time()
    tries = 0
    while True:
        tries += 1
        ok, text = run("build", cmd, report=False, timeout=300)
        if ok:
            return True
        files = build_files(text)
        mine = [x for x in files if x.startswith(here)]
        other = [x for x in files if not x.startswith(here)]
        if files and not other:
            out.append("## browser build FAILED (compile error in your part)\n" + text[-6000:])
            return False
        if files and not mine:  # compile error only in someone else's files: wait for them to fix it
            if time.time() - t0 > BLOCK_WAIT:
                out.append("## BLOCKED by another island (not your code): compile error in " + ", ".join(sorted(set(other))[:5])
                           + f" for {BLOCK_WAIT}s. Do not change those files; re-run the check later.\n" + text[-1500:])
                return False
            time.sleep(20)
            continue
        if files:  # both: report as your problem, it includes your files
            out.append("## browser build FAILED (compile error)\n" + text[-6000:])
            return False
        infra = text
        if tries >= 3:
            out.append("## INFRASTRUCTURE PROBLEM (not your code): the build failed 3 times without a compile error "
                       "(probably files being replaced in public/ by another job). Re-run the check; do not change code for this.\n" + infra[-2000:])
            return False
        time.sleep(15)


def browser_tests():
    for attempt in range(1, 4):
        port = 4200 + (RUN + attempt * 37) % 700 if attempt > 1 else None
        env = {"E2E_WORKERS": "3", "E2E_RUN": str(RUN), "E2E_PREBUILT": "1"}
        if port:
            env["E2E_PORT"] = str(port)
        ok, text = run("browser tests", f"npx playwright test --grep {part}", env=env, report=False)
        if ok:
            return
        if re.search(r"was not able to start|EADDRINUSE|already used|Timed out waiting .* from config\.webServer", text):
            if attempt < 3:
                time.sleep(10)
                continue
            out.append("## INFRASTRUCTURE PROBLEM (not your code): the test web server would not start 3 times.\n" + text[-1500:])
            return
        out.append("## browser tests FAILED\n" + text[-9000:])
        return


here = "src/world" if part == "world" else f"src/islands/{part}/"
ok = run("types", "npx tsc --noEmit", keep=here) & run("unit tests", f"npx vitest run {part}")
if part != "world" and "games: GameDef[] = []" in (WEB / here / "index.ts").read_text(encoding="utf-8"):
    out.append("## no games registered in index.ts")
elif ok:
    f = slot()
    stop = threading.Event()
    threading.Thread(target=keep_slot, args=(f, stop), daemon=True).start()
    try:
        if build_ok(here):
            browser_tests()
    finally:
        stop.set()
        f.unlink(missing_ok=True)
report = "\n\n".join(out) or "ALL OK"
(ROOT / "tools/.cache/check").mkdir(parents=True, exist_ok=True)
(ROOT / f"tools/.cache/check/{part}.txt").write_text(report, encoding="utf-8")
print(report)
sys.exit(1 if out else 0)
