#!/usr/bin/env python3
"""게임 시험 실행: python3 tests/runner.py [이름 ...]   이름을 빼면 전부 (ego-browser 필요)"""
import subprocess, sys, tempfile, threading, time
from concurrent.futures import ThreadPoolExecutor
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
JOBS = 3                                    # 너무 많이 겹치면 실시간 시험이 흔들린다
RUN = time.strftime("%H%M%S")
SHOT = tempfile.mkdtemp(prefix="game-room-")
GAMES = len(list(ROOT.glob("*/index.html")))


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def ego(code):
    return subprocess.run(["ego-browser", "nodejs"], input=code, capture_output=True, text=True, timeout=400)


def run(name):
    # 시험마다 포트가 다른 서버를 띄워 localStorage가 섞이지 않게 한다
    server = ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=ROOT))
    threading.Thread(target=server.serve_forever, daemon=True).start()
    code = (ROOT / "tests" / f"{name}.mjs").read_text(encoding="utf-8")
    for key, value in {"PORT": server.server_port, "RUN": RUN, "SHOT": SHOT, "GAMES": GAMES}.items():
        code = code.replace(f"__{key}__", str(value))
    start = time.time()
    done = ego(code)
    server.shutdown()
    lines = (done.stdout + done.stderr).splitlines()
    result = next((x for x in lines if x.startswith("RESULT:")), None)
    if result is None:                      # 도중에 멈춤: 오류 줄을 보여 주고 남은 브라우저 공간을 닫는다
        ego(f'const t = await useTaskSpace("game room {name} {RUN}"); await t.finish({{ keep: [] }});')
        shown, result = [x for x in lines if "Error" in x][:3] or lines[-12:], "RESULT: 중단됨"
    else:
        shown = [x for x in lines if x.startswith("FAIL")]
    print(f"{name:8} {result}  ({time.time() - start:.0f}초)", *("    " + x[:500] for x in shown), sep="\n", flush=True)
    return result.endswith(" 0 failed")


names = sys.argv[1:] or sorted(p.stem for p in (ROOT / "tests").glob("*.mjs"))
with ThreadPoolExecutor(JOBS) as pool:
    passed = list(pool.map(run, names))
print(f"\n{sum(passed)}/{len(names)} 통과, 화면 캡처: {SHOT}")
sys.exit(not all(passed))
