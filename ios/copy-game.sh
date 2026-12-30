#!/bin/bash
set -euo pipefail
repo="$(cd "$(dirname "$0")/.." && pwd)"
out="${1:?Pass app bundle destination}/Game"
mkdir -p "$out"
# Exactly the same game engine and art assets as Android, copied from source.
for file in index.html style.css campaign-map.css i18n.js levels.js land.js art.js icons.js game.js campaigns.js locomotives.js locomotive-art.js countries.js international-locomotives.js international-locomotive-art.js country-map.js international-map.css driver.js driver-art.js online.js online.css "$repo"/postcard-*.webp; do
    cp "$repo/${file##*/}" "$out/"
done
