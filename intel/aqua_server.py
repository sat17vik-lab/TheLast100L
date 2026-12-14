"""
AQUA Intel AI server for LAST 100 LITRES
=========================================
Runs the game's AI Emergency Advisor on Intel hardware with OpenVINO.

  * Forecast model: a small neural network (trained on 360k simulated city-hours)
    that predicts each sector's stability 6h and 12h ahead. Built as an OpenVINO
    model and compiled on the best Intel device (NPU > GPU > CPU).
  * Language model (optional): an INT4 LLM through OpenVINO GenAI writes AQUA's
    spoken briefing from the live city state.
  * Serves the game itself at http://127.0.0.1:8765/ so everything is same-origin.

Usage:  python aqua_server.py [--device AUTO|NPU|GPU|CPU] [--no-llm] [--port 8765]
Standard library + openvino (+ openvino-genai, huggingface_hub for the LLM).
"""
import argparse, json, os, sys, time, threading, platform, webbrowser
from http.server import ThreadingHTTPServer, BaseHTTPRequestHandler

import numpy as np
import openvino as ov
import openvino.opset13 as ops

HERE = os.path.dirname(os.path.abspath(__file__))
GAME = os.path.join(HERE, "last-100-litres.html")
WEIGHTS = os.path.join(HERE, "forecast_weights.json")
MODELS_DIR = os.path.join(HERE, "models")
LLM_CANDIDATES = [
    "OpenVINO/Qwen2.5-1.5B-Instruct-int4-ov",
    "OpenVINO/TinyLlama-1.1B-Chat-v1.0-int4-ov",
    "llmware/qwen2.5-0.5b-instruct-ov",
]

STATE = {"device": None, "device_name": None, "devices": [], "forecast": {"calls": 0, "last_ms": 0.0, "avg_ms": 0.0},
         "llm": {"status": "disabled", "model": None, "device": None, "calls": 0, "last_ms": 0.0, "tokens_per_s": 0.0, "error": None}}
LOCK = threading.Lock()


def pick_device(core, wanted):
    devs = core.available_devices
    STATE["devices"] = [{"id": d, "name": core.get_property(d, "FULL_DEVICE_NAME")} for d in devs]
    if wanted != "AUTO":
        return wanted if any(d.startswith(wanted) for d in devs) else "CPU"
    for pref in ("NPU", "GPU", "CPU"):
        for d in devs:
            if d.startswith(pref):
                return d
    return "CPU"


OPT_PLANS = 4096  # candidate allocations scored per optimiser call (batched: GPU-friendly)


def mlp_model(w, rows, name):
    x = ops.parameter([rows, 8], ov.Type.f32, name="sector_features")
    h = x
    for i, (W, b) in enumerate(w["layers"]):
        h = ops.matmul(h, ops.constant(np.array(W, np.float32)), False, False)
        h = ops.add(h, ops.constant(np.array(b, np.float32)))
        h = ops.relu(h) if i < len(w["layers"]) - 1 else ops.sigmoid(h)
    return ov.Model([h], [x], name)


def build_optimisers(core, w):
    """Compile the batched plan scorer on EVERY Intel device available (CPU, GPU, NPU) so the
    game can show a live side-by-side comparison and use the fastest one."""
    out = {}
    for d in core.available_devices:
        try:
            cfg = {"PERFORMANCE_HINT": "LATENCY"}
            out[d] = core.compile_model(mlp_model(w, OPT_PLANS * 4, "aqua_plan_optimiser"), d, cfg)
            print(f"[AQUA] plan optimiser compiled on {d}")
        except Exception as e:
            print(f"[AQUA] optimiser not available on {d}: {e}")
    return out


def plan_features(sectors, plans):
    """plans: [B,4] litres. sectors: list of 4 dicts (d, stab, trust, infra, hl, phase, eff). -> [B*4, 8]"""
    B = plans.shape[0]; f = np.zeros((B, 4, 8), np.float32)
    for i, p in enumerate(sectors):
        d = max(1e-3, p["d"]); hl = max(1.0, p["hl"]); s = plans[:, i]
        f[:, i, 0] = np.minimum(1, (s / hl) / d); f[:, i, 1] = p["stab"] / 100; f[:, i, 2] = p["trust"] / 100; f[:, i, 3] = p["infra"] / 100
        f[:, i, 4] = hl / 72; f[:, i, 5] = p["phase"]; f[:, i, 6] = np.minimum(3, s / (d * hl)); f[:, i, 7] = p["eff"]
    return f.reshape(B * 4, 8)


def random_plans(avail, current, seed=7):
    rng = np.random.default_rng(seed)
    fr = rng.dirichlet(np.ones(4) * 1.6, OPT_PLANS).astype(np.float32)
    plans = np.floor(fr * avail * 2) / 2
    plans[0] = np.array(current, np.float32)  # always score the commander's own plan too
    return plans


def build_forecaster(core, device):
    w = json.load(open(WEIGHTS))
    x = ops.parameter([4, 8], ov.Type.f32, name="sector_features")  # 4 sectors x 8 features (static shape: NPU-friendly)
    h = x
    for i, (W, b) in enumerate(w["layers"]):
        h = ops.matmul(h, ops.constant(np.array(W, np.float32)), False, False)
        h = ops.add(h, ops.constant(np.array(b, np.float32)))
        h = ops.relu(h) if i < len(w["layers"]) - 1 else ops.sigmoid(h)
    model = ov.Model([h], [x], "aqua_stability_forecaster")
    try:
        compiled = core.compile_model(model, device)
    except Exception as e:  # e.g. NPU driver missing -> fall back
        print(f"[AQUA] {device} failed for forecaster ({e}); using CPU")
        device = "CPU"; compiled = core.compile_model(model, "CPU")
    return compiled, device, w


def load_llm(device):
    try:
        import openvino_genai as ov_genai
    except ImportError:
        STATE["llm"].update(status="unavailable", error="openvino-genai not installed"); return None
    path = None
    for repo in LLM_CANDIDATES:
        local = os.path.join(MODELS_DIR, repo.split("/")[-1])
        if os.path.exists(os.path.join(local, "openvino_model.xml")):
            path = local; break
    if path is None:
        try:
            from huggingface_hub import snapshot_download
        except ImportError:
            STATE["llm"].update(status="unavailable", error="huggingface_hub not installed"); return None
        for repo in LLM_CANDIDATES:
            try:
                STATE["llm"].update(status="downloading " + repo)
                print(f"[AQUA] downloading {repo} (one time)...")
                path = snapshot_download(repo, local_dir=os.path.join(MODELS_DIR, repo.split("/")[-1]))
                break
            except Exception as e:
                print(f"[AQUA] could not download {repo}: {e}")
        if path is None:
            STATE["llm"].update(status="unavailable", error="model download failed"); return None
    order = [device] + [d for d in ("GPU", "CPU") if d != device]
    for dev in order:
        try:
            STATE["llm"].update(status=f"loading on {dev}")
            pipe = ov_genai.LLMPipeline(path, dev.split(".")[0])
            STATE["llm"].update(status="ready", model=os.path.basename(path), device=dev, error=None)
            print(f"[AQUA] LLM {os.path.basename(path)} ready on {dev}")
            return pipe
        except Exception as e:
            print(f"[AQUA] LLM failed on {dev}: {e}")
    STATE["llm"].update(status="unavailable", error="could not compile LLM"); return None


class Aqua:
    def __init__(self, args):
        self.core = ov.Core(); self.args_device = args.device
        self.device = pick_device(self.core, args.device)
        self.fc, self.fc_device, self.meta = build_forecaster(self.core, self.device)
        self.req = self.fc.create_infer_request()
        STATE["device"] = self.fc_device
        STATE["device_name"] = self.core.get_property(self.fc_device, "FULL_DEVICE_NAME")
        self.opt = build_optimisers(self.core, self.meta)
        self.opt_req = {d: c.create_infer_request() for d, c in self.opt.items()}
        self.benchmark()
        self.llm = None
        if not args.no_llm:
            threading.Thread(target=self._load_llm, daemon=True).start()

    def _score(self, dev, feats):
        t = time.perf_counter(); out = self.opt_req[dev].infer({0: feats})[self.opt[dev].output(0)]; ms = (time.perf_counter() - t) * 1000
        return np.array(out).reshape(OPT_PLANS, 4, 2), ms

    def benchmark(self, rounds=12):
        """Measure the plan optimiser on each Intel device (after warm-up)."""
        demo = [{"d": 0.45, "stab": 50, "trust": 50, "infra": 70, "hl": 60, "phase": 0, "eff": 1}] * 4
        feats = plan_features(demo, random_plans(95, [20, 20, 20, 20]))
        res = []
        with LOCK:
            for d in self.opt:
                try:
                    for _ in range(3): self._score(d, feats)
                    ts = sorted(self._score(d, feats)[1] for _ in range(rounds))
                    ms = ts[len(ts) // 2]
                    res.append({"id": d, "name": self.core.get_property(d, "FULL_DEVICE_NAME"), "ms": round(ms, 3), "plans_per_s": int(OPT_PLANS / (ms / 1000))})
                except Exception as e:
                    print(f"[AQUA] benchmark failed on {d}: {e}")
        res.sort(key=lambda r: r["ms"])
        STATE["bench"] = res; STATE["opt_device"] = res[0]["id"] if res else None; STATE["opt_plans"] = OPT_PLANS
        for r in res: print(f"[AQUA] optimiser on {r['id']}: {r['ms']:.2f} ms for {OPT_PLANS} plans ({r['plans_per_s']:,} plans/s)")

    def optimise(self, body):
        sectors, avail = body["sectors"], float(body["avail"])
        plans = random_plans(avail, body.get("current", [0, 0, 0, 0]), int(body.get("seed", 7)))
        feats = plan_features(sectors, plans)
        runs, pred = [], None
        devs = list(self.opt) if body.get("compare", True) else [STATE.get("opt_device") or next(iter(self.opt))]
        with LOCK:
            for d in devs:
                p, ms = self._score(d, feats)
                runs.append({"id": d, "name": self.core.get_property(d, "FULL_DEVICE_NAME"), "ms": round(ms, 3)})
                if pred is None or d == STATE.get("opt_device"): pred = p
        h12 = pred[:, :, 1] * 100
        pop = np.array(body.get("weights", [1, 1, 1, 1]), np.float32)
        score = h12.min(axis=1) + 0.35 * (h12 * pop).sum(axis=1) / pop.sum()
        best = int(np.argmax(score))
        runs.sort(key=lambda r: r["ms"])
        return {"plan": plans[best].tolist(), "h12": h12[best].round(1).tolist(), "current_h12": h12[0].round(1).tolist(),
                "worst": float(h12[best].min().round(1)), "current_worst": float(h12[0].min().round(1)), "plans": OPT_PLANS, "runs": runs, "used": runs[0]["id"] if body.get("compare", True) else devs[0]}

    def _load_llm(self):
        dev = self.device
        if self.args_device == "AUTO" and any(d.startswith("GPU") for d in self.core.available_devices):
            dev = next(d for d in self.core.available_devices if d.startswith("GPU"))
        self.llm = load_llm(dev)

    def forecast(self, feats):
        x = np.array(feats, np.float32).reshape(4, 8)
        with LOCK:
            t = time.perf_counter(); out = self.req.infer({0: x})[self.fc.output(0)]; ms = (time.perf_counter() - t) * 1000
            f = STATE["forecast"]; f["calls"] += 1; f["last_ms"] = ms; f["avg_ms"] = f["avg_ms"] + (ms - f["avg_ms"]) / f["calls"]
        return (np.array(out) * 100).round(1).tolist(), ms

    def advise(self, summary):
        if self.llm is None:
            return None
        import re
        import openvino_genai as ov_genai
        prompt = ("You are AQUA, the calm AI emergency advisor of a city in a water crisis. Lower stability means more urgent. "
                  "Reply with exactly 3 short plain sentences, no headings or lists: "
                  "1) name the most urgent sector and its stability, 2) predict what happens in the next 12 hours, "
                  "3) suggest one concrete reallocation. Never decide for the Commander.\nLive data (most urgent first):\n" + summary)
        cfg = ov_genai.GenerationConfig(); cfg.max_new_tokens = 120; cfg.do_sample = False
        with LOCK:
            t = time.perf_counter()
            res = self.llm.generate([prompt], cfg)
            ms = (time.perf_counter() - t) * 1000
        try:
            text = res.texts[0]
        except Exception:
            text = str(res)
        text = re.sub(r"\*\*[^*]+:\*\*", "", text).replace("**", "").strip()
        sents = re.split(r"(?<=[.!?])\s+", text)
        text = " ".join(sents[:3]).strip()
        tps = None
        try:
            tps = round(float(res.perf_metrics.get_throughput().mean), 1)
        except Exception:
            tps = round(max(1, len(text.split()) * 1.3) / (ms / 1000), 1)
        l = STATE["llm"]; l["calls"] += 1; l["last_ms"] = ms; l["tokens_per_s"] = tps
        return {"text": text, "ms": ms, "tokens_per_s": tps}


AQ = None


class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass

    def _send(self, code, body, ctype="application/json"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(code); self.send_header("Content-Type", ctype); self.send_header("Content-Length", str(len(data)))
        self.send_header("Access-Control-Allow-Origin", "*"); self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Allow-Private-Network", "true"); self.send_header("Cache-Control", "no-store")
        self.end_headers(); self.wfile.write(data)

    def do_OPTIONS(self): self._send(204, b"", "text/plain")

    def do_GET(self):
        if self.path in ("/", "/index.html"):
            return self._send(200, open(GAME, "rb").read(), "text/html; charset=utf-8")
        if self.path.startswith("/status"):
            return self._send(200, {"ok": True, "openvino": ov.__version__, "cpu": platform.processor(), **STATE,
                                    "model": {"name": "aqua_stability_forecaster", "val_mae_points": AQ.meta.get("val_mae_points"), "naive_mae_points": AQ.meta.get("naive_mae_points")}})
        self._send(404, {"error": "not found"})

    def do_POST(self):
        n = int(self.headers.get("Content-Length", 0)); body = json.loads(self.rfile.read(n) or b"{}")
        try:
            if self.path == "/forecast":
                pred, ms = AQ.forecast(body["features"])
                return self._send(200, {"pred": pred, "ms": ms, "device": STATE["device"]})
            if self.path == "/optimise":
                return self._send(200, AQ.optimise(body))
            if self.path == "/advise":
                r = AQ.advise(body.get("summary", ""))
                return self._send(200, r or {"text": None, "status": STATE["llm"]["status"]})
        except Exception as e:
            return self._send(500, {"error": str(e)})
        self._send(404, {"error": "not found"})


def main():
    global AQ
    ap = argparse.ArgumentParser()
    ap.add_argument("--device", default="AUTO"); ap.add_argument("--port", type=int, default=8765)
    ap.add_argument("--no-llm", action="store_true"); ap.add_argument("--no-browser", action="store_true")
    a = ap.parse_args()
    AQ = Aqua(a)
    print(f"[AQUA] OpenVINO {ov.__version__} | devices: {[d['id'] for d in STATE['devices']]}")
    print(f"[AQUA] forecaster compiled on {STATE['device']} ({STATE['device_name']})")
    url = f"http://127.0.0.1:{a.port}/"
    print(f"[AQUA] game running at {url}  (Ctrl+C to stop)")
    if not a.no_browser:
        threading.Timer(1.0, lambda: webbrowser.open(url)).start()
    ThreadingHTTPServer(("127.0.0.1", a.port), H).serve_forever()


if __name__ == "__main__":
    main()
