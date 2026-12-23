#!/usr/bin/env bash
# ./build.sh          — быстрая пересборка: тексты поверх готовой 3D-картинки + звук (пара минут)
# ./build.sh --3d     — полный пересчёт 3D (цвета, слова на блоках); на 4 ядрах 1,5-2 часа
set -euo pipefail
D="$(cd "$(dirname "$0")" && pwd)"; W="${WORK:-/tmp/dental-build}"; PY="${PY:-python3}"; mkdir -p "$W"
if [[ "${1:-}" == "--3d" ]]; then
  # BPY — python, в котором установлены bpy и scikit-image
  "${BPY:-python3}" "$D/src/scene.py" --out "$W/frames" --scale "${SCALE:-70}" --samples "${SAMPLES:-10}"
  cp "$W/frames/track.json" "$D/src/track.json"
  ffmpeg -v error -y -framerate 30 -i "$W/frames/%04d.png" -vf "scale=1080:1920:flags=lanczos:out_color_matrix=bt709:out_range=tv,format=yuv444p,unsharp=5:5:0.35:5:5:0,format=yuv420p" -c:v libx264 -crf 15 -preset slow -colorspace bt709 -color_primaries bt709 -color_trc bt709 "$D/src/plate.mp4"
fi
rm -rf "$W/overlay"; node "$D/src/overlay.js" "$W/overlay" "$D/src/track.json"
"$PY" "$D/src/audio.py" "$W/raw.wav"
# громкость: два прохода loudnorm (линейно), цель -14 LUFS / -1,5 dBTP
AF="loudnorm=I=-14:TP=-1.5:LRA=11"
J=$(ffmpeg -hide_banner -i "$W/raw.wav" -af "alimiter=limit=0.6:attack=3:release=80:level=false,$AF:print_format=json" -f null - 2>&1 | sed -n '/{/,/}/p')
v(){ echo "$J" | grep "\"$1\"" | cut -d'"' -f4; }
AF="alimiter=limit=0.6:attack=3:release=80:level=false,$AF:measured_I=$(v input_i):measured_TP=$(v input_tp):measured_LRA=$(v input_lra):measured_thresh=$(v input_thresh):offset=$(v target_offset):linear=true"
ffmpeg -v error -y -i "$D/src/plate.mp4" -framerate 30 -i "$W/overlay/%04d.png" -i "$W/raw.wav" \
  -filter_complex "[0:v]vignette=PI/14,format=yuv444p[a];[1:v]scale=out_color_matrix=bt709:out_range=tv,format=yuva444p[t];[a][t]overlay=format=yuv444,noise=alls=2:allf=t,format=yuv420p[v];[2:a]$AF,aresample=48000[au]" \
  -map "[v]" -map "[au]" -t 15 -r 30 -c:v libx264 -profile:v high -crf "${CRF:-18}" -preset slow -colorspace bt709 -color_primaries bt709 -color_trc bt709 \
  -c:a aac -b:a 192k -movflags +faststart "$D/dental-demo.mp4"
ffmpeg -v error -y -ss 14.3 -i "$D/dental-demo.mp4" -vf scale=in_color_matrix=bt709 -frames:v 1 "$D/cover.png"
ls -la "$D/dental-demo.mp4"
