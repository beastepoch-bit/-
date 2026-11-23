#!/usr/bin/env bash
# Build one episode end to end: voice + timeline + music → frames → final MP4.
#   ./make.sh                      the episode named in series.js
#   ./make.sh ep02-something       another episode (folder name in episodes/)
#   ./make.sh ep02-something --draft   half resolution, for a quick look
set -euo pipefail
cd "$(dirname "$0")"

if [ "${1:-}" != "" ] && [ "${1:0:2}" != "--" ]; then export EPISODE="$1"; shift; fi
NAME="${EPISODE:-$(node -p "require('./series').episode")}"
[ -f "episodes/$NAME/script.js" ] || { echo "нет episodes/$NAME/script.js"; exit 1; }

echo "▶ озвучка, таймлайн, музыка ($NAME)"
node song.js
echo "▶ кадры"
node engine/render.js video "$@"
echo "▶ сборка MP4"
node engine/render.js mux "$NAME" "$@"
echo "✓ готово: $(ls -t out/"$NAME"*.mp4 | head -1)"
