"""Serve the local benchmark and capture its result. Bind to loopback only."""
import argparse
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument("work_dir", type=Path)
parser.add_argument("--port", type=int, default=26832)
args = parser.parse_args()
here = Path(__file__).resolve().parent
routes = {
    "/": (here / "browser.html", "text/html"),
    "/browser-worker.js": (here / "browser-worker.js", "text/javascript"),
    "/snarkjs.min.js": (args.work_dir / "node_modules/snarkjs/build/snarkjs.min.js", "text/javascript"),
    "/input.json": (here / "input.json", "application/json"),
    "/circuit.wasm": (args.work_dir / "circuit_js/circuit.wasm", "application/wasm"),
    "/move-BENCHMARK-ONLY.zkey": (args.work_dir / "move-BENCHMARK-ONLY.zkey", "application/octet-stream"),
}

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        entry = routes.get(self.path)
        if entry is None or not entry[0].is_file():
            self.send_error(404)
            return
        path, content_type = entry
        data = path.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cross-Origin-Opener-Policy", "same-origin")
        self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.end_headers()
        self.wfile.write(data)

    def do_POST(self):
        if self.path != "/results" or self.headers.get("Origin") != f"http://127.0.0.1:{args.port}":
            self.send_error(403)
            return
        length = int(self.headers.get("Content-Length", "0"))
        if not 0 < length <= 100_000:
            self.send_error(413)
            return
        (args.work_dir / "browser-result.json").write_bytes(self.rfile.read(length))
        self.send_response(204)
        self.end_headers()

ThreadingHTTPServer(("127.0.0.1", args.port), Handler).serve_forever()
