#!/usr/bin/env python3
"""Нарезка длинного видео на короткие интересные клипы с субтитрами.

Шаги:
  1. Распознаём речь (faster-whisper) с таймкодами каждого слова.
  2. Ищем интересные моменты: через Claude (если есть ключ API)
     или локальной эвристикой (громкость, темп речи, эмоции).
  3. Вырезаем каждый момент через ffmpeg, при желании делаем вертикальный
     формат 9:16 и вшиваем крупные субтитры по 2–4 слова.

Пример:
  python clipper.py video.mp4 --count 5 --vertical
"""

from __future__ import annotations

import argparse
import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass, asdict
from pathlib import Path

import numpy as np

# --------------------------------------------------------------------------
# Структуры данных
# --------------------------------------------------------------------------


@dataclass
class Word:
    start: float
    end: float
    text: str


@dataclass
class Segment:
    start: float
    end: float
    text: str
    words: list[Word]


@dataclass
class Clip:
    start: float
    end: float
    title: str
    reason: str
    score: float = 0.0


# --------------------------------------------------------------------------
# Утилиты ffmpeg
# --------------------------------------------------------------------------


def run(cmd: list[str]) -> None:
    proc = subprocess.run(cmd, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
    if proc.returncode != 0:
        sys.stderr.write(proc.stderr[-3000:])
        raise RuntimeError(f"Команда завершилась с ошибкой: {' '.join(cmd[:3])} ...")


def require_ffmpeg() -> None:
    for tool in ("ffmpeg", "ffprobe"):
        if shutil.which(tool) is None:
            sys.exit(f"Не найден {tool}. Установите ffmpeg: https://ffmpeg.org/download.html")


def probe(path: Path) -> tuple[float, int, int]:
    """Возвращает (длительность, ширина, высота)."""
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-select_streams", "v:0",
         "-show_entries", "stream=width,height:format=duration",
         "-of", "json", str(path)],
        stdout=subprocess.PIPE, text=True, check=True,
    ).stdout
    info = json.loads(out)
    duration = float(info["format"]["duration"])
    streams = info.get("streams") or [{}]
    return duration, int(streams[0].get("width", 0)), int(streams[0].get("height", 0))


def extract_audio(video: Path, wav: Path) -> None:
    run(["ffmpeg", "-y", "-i", str(video), "-vn", "-ac", "1", "-ar", "16000",
         "-c:a", "pcm_s16le", str(wav)])


def loudness_per_second(wav: Path) -> np.ndarray:
    """Громкость (RMS) за каждую секунду, нормированная 0..1."""
    import wave

    with wave.open(str(wav), "rb") as w:
        rate = w.getframerate()
        data = np.frombuffer(w.readframes(w.getnframes()), dtype=np.int16).astype(np.float32)
    if data.size == 0:
        return np.zeros(1)
    n = int(math.ceil(data.size / rate))
    data = np.pad(data, (0, n * rate - data.size))
    rms = np.sqrt((data.reshape(n, rate) ** 2).mean(axis=1))
    peak = rms.max() or 1.0
    return rms / peak


# --------------------------------------------------------------------------
# 1. Распознавание речи
# --------------------------------------------------------------------------


def transcribe(wav: Path, model_size: str, language: str | None) -> list[Segment]:
    from faster_whisper import WhisperModel

    print(f"→ Распознаю речь (модель whisper «{model_size}»)…")
    model = WhisperModel(model_size, device="auto", compute_type="int8")
    segments_iter, info = model.transcribe(
        str(wav), language=language, word_timestamps=True, vad_filter=True,
    )
    print(f"  язык: {info.language}, длительность: {info.duration:.0f} с")
    segments: list[Segment] = []
    for s in segments_iter:
        words = [Word(w.start, w.end, w.word.strip()) for w in (s.words or []) if w.word.strip()]
        segments.append(Segment(s.start, s.end, s.text.strip(), words))
        print(f"  [{fmt_time(s.start)}] {s.text.strip()}")
    return segments


# --------------------------------------------------------------------------
# 2a. Поиск моментов через Claude
# --------------------------------------------------------------------------

CLAUDE_MODEL = "claude-opus-5-5"

CLIPS_SCHEMA = {
    "type": "object",
    "properties": {
        "clips": {
            "type": "array",
            "items": {
                "type": "object",
                "properties": {
                    "start": {"type": "number", "description": "Начало клипа в секундах"},
                    "end": {"type": "number", "description": "Конец клипа в секундах"},
                    "title": {"type": "string", "description": "Короткий цепляющий заголовок"},
                    "reason": {"type": "string", "description": "Почему этот момент интересен"},
                    "score": {"type": "number", "description": "Оценка вирусности 1-10"},
                },
                "required": ["start", "end", "title", "reason", "score"],
                "additionalProperties": False,
            },
        }
    },
    "required": ["clips"],
    "additionalProperties": False,
}


def find_moments_claude(segments: list[Segment], count: int, min_len: float,
                        max_len: float) -> list[Clip]:
    import anthropic

    transcript = "\n".join(f"[{s.start:.1f}-{s.end:.1f}] {s.text}" for s in segments)
    prompt = (
        "Ниже расшифровка видео с таймкодами в секундах. Найди до "
        f"{count} самых интересных моментов для коротких вертикальных роликов "
        "(Shorts, Reels, TikTok).\n\n"
        "Хороший клип: сильный крючок в первые 2–3 секунды, законченная мысль, "
        "эмоция, юмор, неожиданный факт, спор или полезный совет. "
        f"Длина каждого клипа от {min_len:.0f} до {max_len:.0f} секунд. "
        "Начало и конец ставь на границах фраз из расшифровки, чтобы не обрывать слова. "
        "Клипы не должны пересекаться. Заголовок пиши на языке видео.\n\n"
        f"<transcript>\n{transcript}\n</transcript>"
    )

    client = anthropic.Anthropic()
    print(f"→ Ищу интересные моменты через Claude ({CLAUDE_MODEL})…")
    with client.beta.messages.stream(
        model=CLAUDE_MODEL,
        max_tokens=64000,
        betas=["server-side-fallback-2026-07-01"],
        fallbacks="default",
        output_config={
            "effort": "medium",
            "format": {"type": "json_schema", "schema": CLIPS_SCHEMA},
        },
        messages=[{"role": "user", "content": prompt}],
    ) as stream:
        response = stream.get_final_message()

    if response.stop_reason == "refusal":
        raise RuntimeError("Claude отказался обрабатывать это видео")
    if response.stop_reason == "max_tokens":
        raise RuntimeError("Ответ Claude обрезан (max_tokens)")

    text = next(b.text for b in response.content if b.type == "text")
    data = json.loads(text)
    return [Clip(c["start"], c["end"], c["title"], c["reason"], c["score"])
            for c in data["clips"]]


# --------------------------------------------------------------------------
# 2b. Поиск моментов локальной эвристикой (без интернета и ключей)
# --------------------------------------------------------------------------

HOOK_WORDS = {
    # русский
    "никогда", "всегда", "секрет", "самый", "самое", "ошибка", "внимание", "важно",
    "смотри", "представь", "шок", "невероятно", "правда", "почему", "как", "деньги",
    "лучший", "худший", "запомни", "главное", "серьёзно", "серьезно", "офигеть",
    # английский
    "never", "always", "secret", "best", "worst", "mistake", "why", "how", "crazy",
    "insane", "money", "truth", "important", "wow", "imagine",
}


def find_moments_heuristic(segments: list[Segment], loud: np.ndarray, duration: float,
                           count: int, min_len: float, max_len: float) -> list[Clip]:
    print("→ Ищу интересные моменты по громкости, темпу речи и ключевым словам…")
    if not segments:
        # Без речи — берём самые громкие участки.
        return loudest_windows(loud, duration, count, min_len, max_len)

    candidates: list[Clip] = []
    target = (min_len + max_len) / 2
    for i, first in enumerate(segments):
        end_idx = i
        while end_idx + 1 < len(segments) and segments[end_idx + 1].end - first.start <= max_len:
            end_idx += 1
            if segments[end_idx].end - first.start >= target:
                break
        start, end = first.start, segments[end_idx].end
        if end - start < min_len:
            continue
        chunk = segments[i:end_idx + 1]
        words = [w for s in chunk for w in s.words]
        text = " ".join(s.text for s in chunk)
        lower = re.findall(r"\w+", text.lower())

        a, b = int(start), max(int(start) + 1, int(math.ceil(end)))
        energy = float(loud[a:b].mean()) if a < len(loud) else 0.0
        energy_peak = float(loud[a:b].max()) if a < len(loud) else 0.0
        speech_rate = len(words) / max(end - start, 1)          # слов в секунду
        emotion = text.count("!") * 1.0 + text.count("?") * 0.6
        hooks = sum(1 for w in lower if w in HOOK_WORDS)
        hook_start = sum(1 for w in re.findall(r"\w+", first.text.lower()) if w in HOOK_WORDS)

        score = (energy * 3 + energy_peak * 2 + min(speech_rate, 4) * 0.8
                 + emotion + hooks * 0.7 + hook_start * 1.5)
        title = first.text.strip()
        title = title if len(title) <= 60 else title[:57].rstrip() + "…"
        candidates.append(Clip(start, end, title,
                               f"громкость {energy:.2f}, {speech_rate:.1f} слов/с, "
                               f"ключевых слов {hooks}, эмоций {emotion:.0f}",
                               round(score, 2)))

    return pick_non_overlapping(candidates, count)


def loudest_windows(loud: np.ndarray, duration: float, count: int,
                    min_len: float, max_len: float) -> list[Clip]:
    length = int((min_len + max_len) / 2)
    cands = []
    for s in range(0, max(1, int(duration) - length + 1), 2):
        cands.append(Clip(float(s), float(min(s + length, duration)), f"Момент {fmt_time(s)}",
                          "самый громкий участок", float(loud[s:s + length].mean())))
    return pick_non_overlapping(cands, count)


def pick_non_overlapping(cands: list[Clip], count: int) -> list[Clip]:
    chosen: list[Clip] = []
    for c in sorted(cands, key=lambda c: c.score, reverse=True):
        if all(c.end <= o.start or c.start >= o.end for o in chosen):
            chosen.append(c)
        if len(chosen) == count:
            break
    return chosen


# --------------------------------------------------------------------------
# 3. Субтитры (ASS) — крупные, по 2–4 слова, текущее слово подсвечено
# --------------------------------------------------------------------------


def ass_time(t: float) -> str:
    t = max(t, 0)
    h, rem = divmod(t, 3600)
    m, s = divmod(rem, 60)
    return f"{int(h)}:{int(m):02d}:{s:05.2f}"


def ass_escape(text: str) -> str:
    return text.replace("\\", "\\\\").replace("{", "(").replace("}", ")")


def build_ass(words: list[Word], clip_start: float, clip_end: float, width: int,
              height: int, words_per_line: int, font: str, highlight: str,
              uppercase: bool) -> str:
    font_size = int(height * 0.065) if height > width else int(height * 0.075)
    margin_v = int(height * (0.28 if height > width else 0.10))
    outline = max(2, font_size // 12)
    # Цвет в ASS: &HBBGGRR
    r, g, b = highlight[0:2], highlight[2:4], highlight[4:6]
    hl = f"&H00{b}{g}{r}".upper()

    header = f"""[Script Info]
ScriptType: v4.00+
PlayResX: {width}
PlayResY: {height}
WrapStyle: 0
ScaledBorderAndShadow: yes

[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Main,{font},{font_size},&H00FFFFFF,&H00FFFFFF,&H00000000,&H80000000,-1,0,0,0,100,100,0,0,1,{outline},{outline // 2},2,{int(width * 0.06)},{int(width * 0.06)},{margin_v},1

[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text
"""
    clip_words = [w for w in words if w.end > clip_start and w.start < clip_end]
    groups = [clip_words[i:i + words_per_line] for i in range(0, len(clip_words), words_per_line)]
    lines = []
    for group in groups:
        texts = [ass_escape(w.text.upper() if uppercase else w.text) for w in group]
        for k, w in enumerate(group):
            start = w.start - clip_start
            # Слово держится на экране до начала следующего (без мерцания).
            if k + 1 < len(group):
                end = group[k + 1].start - clip_start
            else:
                end = w.end - clip_start + 0.15
            end = min(end, clip_end - clip_start)
            if end <= start:
                continue
            parts = [f"{{\\c{hl}}}{t}{{\\c&H00FFFFFF&}}" if j == k else t
                     for j, t in enumerate(texts)]
            lines.append(f"Dialogue: 0,{ass_time(start)},{ass_time(end)},Main,,0,0,0,,"
                         + " ".join(parts))
    return header + "\n".join(lines) + "\n"


# --------------------------------------------------------------------------
# 4. Рендер клипа
# --------------------------------------------------------------------------


def render_clip(video: Path, clip: Clip, words: list[Word], out_path: Path, src_w: int,
                src_h: int, vertical: bool, vertical_mode: str, args) -> None:
    if vertical:
        out_w, out_h = 1080, 1920
        if vertical_mode == "crop":
            vf = f"scale=-2:{out_h},crop={out_w}:{out_h}"
        else:  # blur: исходное видео по центру, сверху и снизу размытый фон
            vf = (f"split[a][b];[a]scale={out_w}:{out_h}:force_original_aspect_ratio=increase,"
                  f"crop={out_w}:{out_h},boxblur=20:2[bg];"
                  f"[b]scale={out_w}:-2[fg];[bg][fg]overlay=(W-w)/2:(H-h)/2")
    else:
        out_w, out_h = src_w - src_w % 2, src_h - src_h % 2
        vf = f"scale={out_w}:{out_h}"

    with tempfile.TemporaryDirectory() as tmp:
        if args.no_subs:
            filt = vf
        else:
            ass_path = Path(tmp) / "subs.ass"
            ass_path.write_text(
                build_ass(words, clip.start, clip.end, out_w, out_h, args.words_per_line,
                          args.font, args.highlight, not args.no_upper),
                encoding="utf-8")
            filt = f"{vf},ass={ass_path.name}"
        # Запускаем из временной папки, чтобы путь к .ass не ломал синтаксис фильтра (Windows).
        cmd = ["ffmpeg", "-y", "-ss", f"{clip.start:.3f}", "-i", str(video.resolve()),
               "-t", f"{clip.end - clip.start:.3f}", "-filter_complex", filt,
               "-c:v", "libx264", "-preset", "veryfast", "-crf", "20",
               "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart",
               str(out_path.resolve())]
        proc = subprocess.run(cmd, cwd=tmp, stdout=subprocess.PIPE, stderr=subprocess.PIPE,
                              text=True)
        if proc.returncode != 0:
            sys.stderr.write(proc.stderr[-3000:])
            raise RuntimeError(f"ffmpeg не смог собрать {out_path.name}")


# --------------------------------------------------------------------------
# Вспомогательное
# --------------------------------------------------------------------------


def fmt_time(t: float) -> str:
    m, s = divmod(int(t), 60)
    return f"{m:02d}:{s:02d}"


def slugify(text: str, limit: int = 40) -> str:
    text = re.sub(r"[^\w\s-]", "", text, flags=re.UNICODE).strip().lower()
    return re.sub(r"[\s_-]+", "_", text)[:limit].strip("_") or "clip"


def snap_to_words(clip: Clip, words: list[Word], duration: float) -> Clip:
    """Небольшой запас по краям, чтобы не обрезать первое и последнее слово."""
    start = max(0.0, clip.start - 0.25)
    end = min(duration, clip.end + 0.4)
    inside = [w for w in words if w.start < end and w.end > start]
    if inside:
        start = max(0.0, min(start, inside[0].start - 0.1))
        end = min(duration, max(end, inside[-1].end + 0.2))
    return Clip(start, end, clip.title, clip.reason, clip.score)


def has_claude_credentials() -> bool:
    if os.environ.get("ANTHROPIC_API_KEY") or os.environ.get("ANTHROPIC_AUTH_TOKEN"):
        return True
    return Path.home().joinpath(".config", "anthropic").exists()


# --------------------------------------------------------------------------
# main
# --------------------------------------------------------------------------


def main() -> None:
    p = argparse.ArgumentParser(
        description="Нарезает видео на короткие интересные клипы и добавляет субтитры.")
    p.add_argument("video", type=Path, help="исходное видео")
    p.add_argument("-o", "--out", type=Path, default=None,
                   help="папка для клипов (по умолчанию <имя_видео>_clips)")
    p.add_argument("-n", "--count", type=int, default=5, help="сколько клипов сделать")
    p.add_argument("--min", dest="min_len", type=float, default=20, help="мин. длина клипа, с")
    p.add_argument("--max", dest="max_len", type=float, default=60, help="макс. длина клипа, с")
    p.add_argument("--vertical", action="store_true", help="вертикальный формат 9:16 (1080×1920)")
    p.add_argument("--vertical-mode", choices=["blur", "crop"], default="blur",
                   help="blur — видео целиком на размытом фоне; crop — обрезать по центру")
    p.add_argument("--finder", choices=["auto", "claude", "local"], default="auto",
                   help="как искать моменты: claude (нужен ключ API), local (без интернета), "
                        "auto — claude если есть ключ, иначе local")
    p.add_argument("--model", default="small",
                   help="модель whisper: tiny, base, small, medium, large-v3 (точнее, но медленнее)")
    p.add_argument("--language", default=None, help="язык речи, например ru или en (по умолчанию авто)")
    p.add_argument("--words-per-line", type=int, default=3, help="слов в субтитре одновременно")
    p.add_argument("--font", default="Arial", help="шрифт субтитров")
    p.add_argument("--highlight", default="FFE600", help="цвет текущего слова, HEX RRGGBB")
    p.add_argument("--no-upper", action="store_true", help="не переводить субтитры в ВЕРХНИЙ регистр")
    p.add_argument("--no-subs", action="store_true", help="без субтитров")
    args = p.parse_args()

    require_ffmpeg()
    video: Path = args.video
    if not video.exists():
        sys.exit(f"Файл не найден: {video}")
    out_dir: Path = args.out or video.with_name(video.stem + "_clips")
    out_dir.mkdir(parents=True, exist_ok=True)

    duration, src_w, src_h = probe(video)
    print(f"Видео: {video.name}, {fmt_time(duration)}, {src_w}×{src_h}")

    with tempfile.TemporaryDirectory() as tmp:
        wav = Path(tmp) / "audio.wav"
        extract_audio(video, wav)
        loud = loudness_per_second(wav)
        segments = transcribe(wav, args.model, args.language)

    words = [w for s in segments for w in s.words]
    (out_dir / "transcript.json").write_text(
        json.dumps([asdict(s) for s in segments], ensure_ascii=False, indent=2), encoding="utf-8")

    finder = args.finder
    if finder == "auto":
        finder = "claude" if segments and has_claude_credentials() else "local"

    clips: list[Clip] = []
    if finder == "claude":
        try:
            clips = find_moments_claude(segments, args.count, args.min_len, args.max_len)
        except Exception as e:  # noqa: BLE001 — при любой ошибке API работаем локально
            print(f"  Claude недоступен ({e}); переключаюсь на локальный поиск.")
    if not clips:
        clips = find_moments_heuristic(segments, loud, duration, args.count,
                                       args.min_len, args.max_len)

    clips = [snap_to_words(c, words, duration) for c in clips if c.end > c.start]
    clips.sort(key=lambda c: c.start)
    if not clips:
        sys.exit("Не удалось найти подходящие моменты. Попробуйте уменьшить --min.")

    print(f"→ Собираю {len(clips)} клип(ов) в {out_dir}/")
    report = []
    for i, clip in enumerate(clips, 1):
        name = f"{i:02d}_{slugify(clip.title)}.mp4"
        print(f"  [{i}/{len(clips)}] {fmt_time(clip.start)}–{fmt_time(clip.end)}  {clip.title}")
        render_clip(video, clip, words, out_dir / name, src_w, src_h,
                    args.vertical, args.vertical_mode, args)
        report.append({"file": name, **asdict(clip)})

    (out_dir / "clips.json").write_text(
        json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"Готово! Клипы и clips.json лежат в {out_dir}")


if __name__ == "__main__":
    main()
