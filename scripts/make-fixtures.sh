#!/usr/bin/env bash
# Generate test clips so verification does not depend on anyone's own footage.
# The three files differ deliberately (resolution, frame rate, audio presence)
# so export has to exercise its normalisation path.
set -euo pipefail

cd "$(dirname "$0")/.."
mkdir -p fixtures

gen() {
  local out=$1
  shift
  if [[ -f $out ]]; then
    echo "  have $out"
    return
  fi
  echo "  make $out"
  ffmpeg -v error -y "$@" "$out"
}

# 10s, 1920x1080, 30fps, with audio.
gen fixtures/a-1080p30.mp4 \
  -f lavfi -i "testsrc=size=1920x1080:rate=30:duration=10" \
  -f lavfi -i "sine=frequency=440:duration=10" \
  -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -shortest

# 8s, 1280x720, 25fps, NO audio track.
gen fixtures/b-720p25-noaudio.mp4 \
  -f lavfi -i "testsrc2=size=1280x720:rate=25:duration=8" \
  -c:v libx264 -preset ultrafast -pix_fmt yuv420p -an

# 6s, vertical 1080x1920, 30fps, with audio — forces pillarboxing on export.
gen fixtures/c-vertical.mp4 \
  -f lavfi -i "smptebars=size=1080x1920:rate=30:duration=6" \
  -f lavfi -i "sine=frequency=880:duration=6" \
  -c:v libx264 -preset ultrafast -pix_fmt yuv420p -c:a aac -shortest

echo "fixtures ready in ./fixtures"
