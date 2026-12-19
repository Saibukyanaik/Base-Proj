#!/usr/bin/env python3
"""Speak Telugu text with the free Piper "Venkatesh" voice (male, te_IN) and save an MP3 (or WAV).

    python3 .claude/skills/telugu-voice/speak.py input.txt out/narration.mp3 [--voice venkatesh|maya|padmavathi]
                                                 [--speed 1.1] [--pause 0.35]

input.txt: Telugu text. One line = one spoken sentence group; blank lines and lines starting with # are skipped.
Everything runs locally. On first use it installs piper-tts into ~/.cache/telugu-voice/venv and downloads the voice
(~63 MB, from huggingface.co/rhasspy/piper-voices) into ~/.cache/telugu-voice/voices. Needs python3 and ffmpeg.
Also writes <out>.lines.json with the start/end time of every line (for captions or video timing).
"""
import argparse, json, os, subprocess, sys, tempfile, urllib.request, wave

CACHE = os.path.expanduser("~/.cache/telugu-voice")
VENV = os.path.join(CACHE, "venv")
PY = os.path.join(VENV, "bin", "python")
HF = "https://huggingface.co/rhasspy/piper-voices/resolve/main/te/te_IN/{v}/medium/te_IN-{v}-medium.{ext}?download=true"


def ensure_piper():
    if os.path.exists(PY) and subprocess.run([PY, "-c", "import piper"], capture_output=True).returncode == 0:
        return
    print("installing piper-tts (first run only)...", flush=True)
    subprocess.run([sys.executable, "-m", "venv", VENV], check=True)
    subprocess.run([PY, "-m", "pip", "install", "-q", "piper-tts>=1.3"], check=True)


def ensure_voice(v):
    d = os.path.join(CACHE, "voices")
    os.makedirs(d, exist_ok=True)
    model = os.path.join(d, f"te_IN-{v}-medium.onnx")
    for ext in ("onnx", "onnx.json"):
        p = os.path.join(d, f"te_IN-{v}-medium.{ext}")
        if not os.path.exists(p):
            print(f"downloading voice {v} ({ext})...", flush=True)
            urllib.request.urlretrieve(HF.format(v=v, ext=ext), p + ".part")
            os.replace(p + ".part", p)
    return model


def read_wav(p):
    with wave.open(p, "rb") as w:
        return w.getframerate(), w.readframes(w.getnframes())


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("text_file")
    ap.add_argument("out")
    ap.add_argument("--voice", default="venkatesh", choices=["venkatesh", "maya", "padmavathi"])
    ap.add_argument("--speed", type=float, default=1.1, help="1.0 = normal, 1.1 = 10%% faster")
    ap.add_argument("--pause", type=float, default=0.35, help="silence between lines, seconds")
    a = ap.parse_args()

    lines = [l.strip() for l in open(a.text_file, encoding="utf-8").read().splitlines()]
    lines = [l for l in lines if l and not l.startswith("#")]
    if not lines:
        sys.exit("no text to speak")
    ensure_piper()
    model = ensure_voice(a.voice)

    tmp = tempfile.mkdtemp()
    pcm, rate, t, timing = b"", 22050, 0.0, []
    for i, line in enumerate(lines):
        wp = os.path.join(tmp, f"{i:03d}.wav")
        r = subprocess.run([PY, "-m", "piper", "-m", model, "-f", wp, "--length-scale", str(1.0 / a.speed),
                            "--sentence-silence", "0.15"], input=line.encode("utf-8"), capture_output=True)
        if r.returncode != 0 or not os.path.exists(wp):
            sys.exit(f"piper failed on line {i + 1}: {r.stderr.decode()[-400:]}")
        rate, data = read_wav(wp)
        dur = len(data) / 2 / rate
        timing.append({"line": i, "text": line, "start": round(t, 3), "end": round(t + dur, 3)})
        gap = b"\x00\x00" * int(rate * a.pause) if i < len(lines) - 1 else b""
        pcm += data + gap
        t += dur + len(gap) / 2 / rate
        print(f"  line {i + 1}/{len(lines)}: {dur:.1f}s", flush=True)

    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    wav_out = a.out if a.out.lower().endswith(".wav") else os.path.join(tmp, "all.wav")
    with wave.open(wav_out, "wb") as w:
        w.setnchannels(1); w.setsampwidth(2); w.setframerate(rate); w.writeframes(pcm)
    if wav_out != a.out:
        subprocess.run(["ffmpeg", "-y", "-loglevel", "error", "-i", wav_out, "-af", "loudnorm=I=-16:TP=-1.5",
                        "-b:a", "160k", a.out], check=True)
    json.dump(timing, open(a.out + ".lines.json", "w"), ensure_ascii=False, indent=1)
    print(f"done: {a.out}  ({t:.1f}s, voice {a.voice}, speed {a.speed})")


if __name__ == "__main__":
    main()
