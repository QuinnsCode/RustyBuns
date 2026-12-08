"""VoxCPM2 bridge for VoxModel: keeps the model loaded and answers the two calls the app makes.

    GET  /voices                     -> [{"id": "...", "label": "..."}]
    POST /render {"text", "voice"}   -> audio/wav

A voice is a reference clip in VOICES_DIR: <id>.wav, plus <id>.txt holding exactly what the clip says
(VoxCPM2 clones best with both). Without a .txt the clip is used as a reference alone.

    pip install voxcpm soundfile
    python3 scripts/voxcpm_bridge.py            # or: bun run bridge

Listens on 127.0.0.1 only, so nothing outside this computer can reach the model.
Env: VOXCPM_PORT (8808), VOXCPM_VOICES (./voices), VOXCPM_MODEL (openbmb/VoxCPM2).
Uses VoxCPM's documented generate() arguments; check them against the version you have installed.
"""

import io
import json
import os
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

import soundfile as sf
from voxcpm import VoxCPM

PORT = int(os.environ.get("VOXCPM_PORT", "8808"))
VOICES = Path(os.environ.get("VOXCPM_VOICES", "voices")).resolve()
MAX_TEXT = 1500

print(f"Loading {os.environ.get('VOXCPM_MODEL', 'openbmb/VoxCPM2')}...", flush=True)
model = VoxCPM.from_pretrained(os.environ.get("VOXCPM_MODEL", "openbmb/VoxCPM2"), load_denoiser=False)
lock = threading.Lock()  # one render at a time on one GPU


def voices():
    return [{"id": p.stem, "label": p.stem.replace("-", " ").replace("_", " ")} for p in sorted(VOICES.glob("*.wav"))]


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, body, kind="application/json"):
        data = body if isinstance(body, bytes) else json.dumps(body).encode()
        self.send_response(status)
        self.send_header("content-type", kind)
        self.send_header("content-length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)

    def do_GET(self):
        if self.path == "/voices":
            return self.reply(200, voices())
        self.reply(404, {"error": "GET /voices or POST /render"})

    def do_POST(self):
        if self.path != "/render":
            return self.reply(404, {"error": "POST /render"})
        try:
            size = min(int(self.headers.get("content-length", "0")), 64_000)
            body = json.loads(self.rfile.read(size) or b"{}")
            text, voice = body.get("text"), body.get("voice")
            if not isinstance(text, str) or not text.strip() or len(text) > MAX_TEXT:
                return self.reply(400, {"error": f"text must be 1 to {MAX_TEXT} characters"})
            ids = {v["id"] for v in voices()}
            if not isinstance(voice, str) or voice not in ids:
                return self.reply(400, {"error": f"no voice {voice!r}; put <id>.wav in {VOICES}"})
            clip = VOICES / f"{voice}.wav"
            words = VOICES / f"{voice}.txt"
            args = {"text": text, "reference_wav_path": str(clip)}
            if words.exists():
                args.update(prompt_wav_path=str(clip), prompt_text=words.read_text().strip())
            with lock:
                wav = model.generate(**args)
            out = io.BytesIO()
            sf.write(out, wav, model.tts_model.sample_rate, format="WAV")
            self.reply(200, out.getvalue(), "audio/wav")
        except Exception as e:  # say what went wrong; the app shows it to the person
            self.reply(500, {"error": str(e)[:300]})

    def log_message(self, fmt, *args):
        print(fmt % args, flush=True)


if __name__ == "__main__":
    VOICES.mkdir(exist_ok=True)
    print(f"VoxCPM2 bridge on http://127.0.0.1:{PORT}, voices from {VOICES}: {[v['id'] for v in voices()]}", flush=True)
    ThreadingHTTPServer(("127.0.0.1", PORT), Handler).serve_forever()
