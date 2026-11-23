#!/usr/bin/env python3
"""RHVoice text-to-speech with exact word timings (through the C API, no extra packages).

Reads a JSON job on stdin:
  {"voice": "Aleksandr-hq", "rate": 0.25, "pitch": 0.0, "out": "out/.tts", "lines": [{"id": "abc", "text": "..."}]}
For every line writes <out>/<id>.wav (mono 16-bit) and <out>/<id>.json:
  {"sr": 24000, "dur": 3.2, "words": [{"pos": 0, "len": 12, "t": 0.0, "end": 0.6}, ...]}
`pos`/`len` are UTF-8 byte offsets into the line text, so the caller can map words back to its tokens.

Needs the Debian/Ubuntu packages: rhvoice rhvoice-russian librhvoice5
"""
import ctypes as C
import json
import os
import sys
import wave

LIB = None
for name in ("libRHVoice.so.5", "libRHVoice.so"):
    try:
        LIB = C.CDLL(name)
        break
    except OSError:
        pass
if LIB is None:
    sys.exit("RHVoice library not found: sudo apt-get install rhvoice rhvoice-russian librhvoice5")

SR_CB = C.CFUNCTYPE(C.c_int, C.c_int, C.c_void_p)
PS_CB = C.CFUNCTYPE(C.c_int, C.POINTER(C.c_short), C.c_uint, C.c_void_p)
MK_CB = C.CFUNCTYPE(C.c_int, C.c_char_p, C.c_void_p)
WD_CB = C.CFUNCTYPE(C.c_int, C.c_uint, C.c_uint, C.c_void_p)
PA_CB = C.CFUNCTYPE(C.c_int, C.c_char_p, C.c_void_p)
DN_CB = C.CFUNCTYPE(None, C.c_void_p)


class Callbacks(C.Structure):
    _fields_ = [("set_sample_rate", SR_CB), ("play_speech", PS_CB), ("process_mark", MK_CB),
                ("word_starts", WD_CB), ("word_ends", WD_CB), ("sentence_starts", WD_CB), ("sentence_ends", WD_CB),
                ("play_audio", PA_CB), ("done", DN_CB)]


class InitParams(C.Structure):
    _fields_ = [("data_path", C.c_char_p), ("config_path", C.c_char_p), ("resource_paths", C.POINTER(C.c_char_p)),
                ("callbacks", Callbacks), ("options", C.c_uint)]


class SynthParams(C.Structure):
    _fields_ = [("voice_profile", C.c_char_p),
                ("absolute_rate", C.c_double), ("absolute_pitch", C.c_double), ("absolute_volume", C.c_double),
                ("relative_rate", C.c_double), ("relative_pitch", C.c_double), ("relative_volume", C.c_double),
                ("punctuation_mode", C.c_int), ("punctuation_list", C.c_char_p), ("capitals_mode", C.c_int), ("flags", C.c_int)]


state = {"sr": 24000, "chunks": [], "n": 0, "starts": {}, "words": []}


def _sr(rate, _u):
    state["sr"] = rate
    return 1


def _speech(ptr, count, _u):
    state["chunks"].append(C.string_at(ptr, count * 2))
    state["n"] += count
    return 1


def _wstart(pos, length, _u):
    state["starts"][pos] = state["n"]
    return 1


def _wend(pos, length, _u):
    t0 = state["starts"].pop(pos, state["n"])
    state["words"].append({"pos": pos, "len": length, "s0": t0, "s1": state["n"]})
    return 1


# keep references so the callbacks are not garbage-collected
CBS = Callbacks(SR_CB(_sr), PS_CB(_speech), MK_CB(0), WD_CB(_wstart), WD_CB(_wend), WD_CB(0), WD_CB(0), PA_CB(0), DN_CB(0))
LIB.RHVoice_new_tts_engine.restype = C.c_void_p
LIB.RHVoice_new_tts_engine.argtypes = [C.POINTER(InitParams)]
LIB.RHVoice_new_message.restype = C.c_void_p
LIB.RHVoice_new_message.argtypes = [C.c_void_p, C.c_char_p, C.c_uint, C.c_int, C.POINTER(SynthParams), C.c_void_p]
LIB.RHVoice_speak.argtypes = [C.c_void_p]
LIB.RHVoice_delete_message.argtypes = [C.c_void_p]


def main():
    job = json.load(sys.stdin)
    out = job.get("out", ".")
    os.makedirs(out, exist_ok=True)
    data = os.environ.get("RHVOICE_DATA", "/usr/share/RHVoice").encode()
    conf = os.environ.get("RHVOICE_CONFIG", "/etc/RHVoice").encode()
    eng = LIB.RHVoice_new_tts_engine(C.byref(InitParams(data, conf, None, CBS, 0)))
    if not eng:
        sys.exit("RHVoice engine failed to start (are the voices installed? apt-get install rhvoice-russian)")
    params = SynthParams(job.get("voice", "Aleksandr-hq").encode(), float(job.get("rate", 0.0)), float(job.get("pitch", 0.0)),
                         0.0, 1.0, 1.0, 1.0, 0, None, 0, 0)
    for line in job["lines"]:
        state.update(chunks=[], n=0, starts={}, words=[])
        raw = line["text"].encode("utf-8")
        msg = LIB.RHVoice_new_message(eng, raw, len(raw), 0, C.byref(params), None)
        LIB.RHVoice_speak(msg)
        LIB.RHVoice_delete_message(msg)
        sr = state["sr"]
        with wave.open(os.path.join(out, line["id"] + ".wav"), "wb") as w:
            w.setnchannels(1)
            w.setsampwidth(2)
            w.setframerate(sr)
            w.writeframes(b"".join(state["chunks"]))
        words = [{"pos": x["pos"], "len": x["len"], "t": round(x["s0"] / sr, 4), "end": round(x["s1"] / sr, 4)} for x in state["words"]]
        with open(os.path.join(out, line["id"] + ".json"), "w", encoding="utf-8") as f:
            json.dump({"sr": sr, "dur": round(state["n"] / sr, 4), "words": words}, f, ensure_ascii=False)
        print(f"tts {line['id']}: {state['n'] / sr:.2f}s, {len(words)} words", file=sys.stderr)


if __name__ == "__main__":
    main()
