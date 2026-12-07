#!/usr/bin/env python3
"""Плеерок: автоматическая нарезка вертикальных роликов с баннером Playerok.

Берёт ваши исходные видео (геймплей и т.п.), режет на ролики нужной длины,
приводит к 1080x1920 (размытый фон), накладывает баннер и опциональный заголовок,
кладёт готовые MP4 в папку out/ и пишет список роликов manifest.csv.

Пример:
  python3 make_shorts.py --input source/ --banner banner.png --out out/
"""
import argparse
import csv
import json
import os
import subprocess
import sys
import tempfile

VIDEO_EXT = {".mp4", ".mov", ".mkv", ".webm", ".avi", ".m4v"}
ANIMATED_BANNER_EXT = {".mp4", ".mov", ".webm", ".gif"}
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"
W, H = 1080, 1920


def probe(path):
    out = subprocess.run(
        ["ffprobe", "-v", "error", "-print_format", "json", "-show_format", "-show_streams", path],
        capture_output=True, text=True, check=True).stdout
    info = json.loads(out)
    dur = float(info["format"]["duration"])
    has_audio = any(s.get("codec_type") == "audio" for s in info["streams"])
    return dur, has_audio


def segments(total, clip_len, min_len, skip_start, skip_end):
    start, end = skip_start, total - skip_end
    res = []
    while end - start >= min_len:
        length = min(clip_len, end - start)
        res.append((start, length))
        start += length
    return res


def banner_xy(pos, margin):
    if pos == "top":
        return f"(W-w)/2:{margin}"
    if pos == "center":
        return "(W-w)/2:(H-h)/2"
    return f"(W-w)/2:H-h-{margin}"


def render(src, start, length, banner, out_path, a, has_audio, title_file):
    cmd = ["ffmpeg", "-y", "-v", "error", "-ss", f"{start:.3f}", "-t", f"{length:.3f}", "-i", src]
    if os.path.splitext(banner)[1].lower() in ANIMATED_BANNER_EXT:
        cmd += ["-stream_loop", "-1", "-i", banner]
    else:
        cmd += ["-loop", "1", "-i", banner]
    if not has_audio:
        cmd += ["-f", "lavfi", "-t", f"{length:.3f}", "-i", "anullsrc=r=44100:cl=stereo"]

    bw = int(W * a.banner_width) // 2 * 2
    b_end = length if a.banner_duration <= 0 else min(length, a.banner_start + a.banner_duration)
    enable = f"between(t,{a.banner_start},{b_end:.3f})"
    f = [
        "[0:v]split[a][b]",
        f"[a]scale={W}:{H}:force_original_aspect_ratio=increase,crop={W}:{H},boxblur=20:2[bg]",
        f"[b]scale={W}:{H}:force_original_aspect_ratio=decrease[fg]",
        "[bg][fg]overlay=(W-w)/2:(H-h)/2[v1]",
        f"[1:v]scale={bw}:-2,format=rgba[bn]",
        f"[v1][bn]overlay={banner_xy(a.banner_pos, a.margin)}:enable='{enable}':shortest=0:eof_action=pass[v2]",
    ]
    last = "v2"
    if title_file:
        y = a.margin if a.banner_pos != "top" else f"H-th-{a.margin}-200"
        f.append(f"[v2]drawtext=fontfile={FONT}:textfile='{title_file}':fontsize=64:fontcolor=white:"
                 f"borderw=5:bordercolor=black:x=(w-tw)/2:y={y}[v3]")
        last = "v3"
    audio = "0:a:0" if has_audio else "2:a:0"
    cmd += ["-filter_complex", ";".join(f), "-map", f"[{last}]", "-map", audio,
            "-t", f"{length:.3f}", "-r", "30", "-c:v", "libx264", "-preset", a.preset, "-crf", "21",
            "-pix_fmt", "yuv420p", "-c:a", "aac", "-b:a", "160k", "-movflags", "+faststart", out_path]
    subprocess.run(cmd, check=True)


def main():
    p = argparse.ArgumentParser(description="Нарезка вертикальных роликов с баннером Playerok")
    p.add_argument("--input", required=True, help="файл или папка с исходными видео")
    p.add_argument("--banner", required=True, help="баннер Playerok: PNG/JPG или анимированный MP4/GIF")
    p.add_argument("--out", default="out", help="папка для готовых роликов")
    p.add_argument("--clip-len", type=float, default=45, help="длина ролика, сек (по умолчанию 45)")
    p.add_argument("--min-len", type=float, default=15, help="минимальная длина последнего куска, сек")
    p.add_argument("--skip-start", type=float, default=0, help="пропустить в начале исходника, сек")
    p.add_argument("--skip-end", type=float, default=0, help="пропустить в конце исходника, сек")
    p.add_argument("--banner-pos", choices=["top", "center", "bottom"], default="bottom")
    p.add_argument("--banner-width", type=float, default=0.9, help="ширина баннера от ширины кадра (0..1)")
    p.add_argument("--banner-start", type=float, default=0, help="с какой секунды показывать баннер")
    p.add_argument("--banner-duration", type=float, default=0, help="сколько секунд показывать (0 = весь ролик)")
    p.add_argument("--margin", type=int, default=160, help="отступ баннера от края кадра, px")
    p.add_argument("--title", default="", help="текст сверху ролика (необязательно)")
    p.add_argument("--max-clips", type=int, default=0, help="ограничить число роликов (0 = без лимита)")
    p.add_argument("--preset", default="veryfast", help="скорость x264: ultrafast..slow")
    a = p.parse_args()

    if not os.path.isfile(a.banner):
        sys.exit(f"Баннер не найден: {a.banner}")
    if os.path.isdir(a.input):
        sources = sorted(os.path.join(a.input, n) for n in os.listdir(a.input)
                         if os.path.splitext(n)[1].lower() in VIDEO_EXT)
    else:
        sources = [a.input]
    if not sources:
        sys.exit("Нет исходных видео")
    os.makedirs(a.out, exist_ok=True)

    title_file = None
    if a.title:
        tf = tempfile.NamedTemporaryFile("w", suffix=".txt", delete=False, encoding="utf-8")
        tf.write(a.title)
        tf.close()
        title_file = tf.name

    rows, made = [], 0
    for src in sources:
        dur, has_audio = probe(src)
        base = os.path.splitext(os.path.basename(src))[0]
        for i, (start, length) in enumerate(segments(dur, a.clip_len, a.min_len, a.skip_start, a.skip_end), 1):
            if a.max_clips and made >= a.max_clips:
                break
            name = f"{base}_part{i:02d}.mp4"
            out_path = os.path.join(a.out, name)
            print(f"[{made + 1}] {name}  ({start:.0f}–{start + length:.0f} с)", flush=True)
            render(src, start, length, a.banner, out_path, a, has_audio, title_file)
            rows.append({"file": name, "source": os.path.basename(src), "start_sec": round(start, 1),
                         "length_sec": round(length, 1), "status": "готов к загрузке",
                         "platform": "", "url": "", "views": ""})
            made += 1

    manifest = os.path.join(a.out, "manifest.csv")
    with open(manifest, "w", newline="", encoding="utf-8-sig") as fh:
        w = csv.DictWriter(fh, fieldnames=list(rows[0].keys()) if rows else ["file"])
        w.writeheader()
        w.writerows(rows)
    if title_file:
        os.unlink(title_file)
    print(f"Готово: {made} роликов в {a.out}/, список — {manifest}")


if __name__ == "__main__":
    main()
