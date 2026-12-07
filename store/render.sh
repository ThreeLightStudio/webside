#!/bin/sh
# Renders the store images from store/src/*.html with headless Chrome.
# Usage: sh store/render.sh
set -e
CHROME="${CHROME:-/Applications/Google Chrome.app/Contents/MacOS/Google Chrome}"
DIR="$(cd "$(dirname "$0")" && pwd)"

shot() { # name width height
  "$CHROME" --headless=new --disable-gpu --hide-scrollbars --force-device-scale-factor=1 \
    --window-size="$2,$3" --screenshot="$DIR/$1.png" "file://$DIR/src/$1.html" >/dev/null 2>&1
  echo "$1.png"
}

shot shot-1 1280 800
shot shot-2 1280 800
shot shot-3 1280 800
shot shot-4 1280 800
shot promo-small 440 280
