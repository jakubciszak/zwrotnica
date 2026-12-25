#!/usr/bin/env bash
# Builds one APK from the checked-out web assets, using only the Android SDK and JDK.
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Set ANDROID_HOME to your Android SDK}"
: "${ZWROTNICA_KEYSTORE:?Set the APK signing keystore path}"
: "${ZWROTNICA_KEYSTORE_PASS_FILE:?Set the private password file path}"
TOOLS="${ANDROID_BUILD_TOOLS:-$ANDROID_HOME/build-tools/36.0.0}"
PLATFORM="$ANDROID_HOME/platforms/android-36/android.jar"
VERSION="$(sed -n 's/.*android:versionName="\([^" ]*\)".*/\1/p' src/main/AndroidManifest.xml)"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]] || { echo "Invalid version" >&2; exit 1; }
OUT="${PWD}/build"
mkdir -p "$OUT"
rm -rf "$OUT"/{res,assets,classes,dex}
mkdir -p "$OUT"/{assets,classes,dex}
rm -f "$OUT"/{unsigned.apk,aligned.apk,Switchyard-${VERSION}.apk,compiled.zip,classes.jar}
for file in index.html style.css campaign-map.css i18n.js levels.js land.js art.js icons.js game.js campaigns.js locomotives.js locomotive-art.js countries.js international-locomotives.js international-locomotive-art.js country-map.js international-map.css driver.js driver-art.js online.js online.css; do
    cp "../$file" "$OUT/assets/"
done
for file in ../postcard-*.webp; do cp "$file" "$OUT/assets/"; done
"$TOOLS/aapt2" compile --dir src/main/res -o "$OUT/compiled.zip"
"$TOOLS/aapt2" link -I "$PLATFORM" --manifest src/main/AndroidManifest.xml \
    -A "$OUT/assets" --min-sdk-version 26 --target-sdk-version 36 \
    -o "$OUT/unsigned.apk" "$OUT/compiled.zip"
javac -encoding UTF-8 -source 8 -target 8 -classpath "$PLATFORM" -d "$OUT/classes" \
    src/main/java/pl/zwrotnica/game/GameActivity.java
jar cf "$OUT/classes.jar" -C "$OUT/classes" .
"$TOOLS/d8" --min-api 26 --lib "$PLATFORM" --output "$OUT/dex" "$OUT/classes.jar"
(cd "$OUT/dex" && zip -q "$OUT/unsigned.apk" classes.dex)
"$TOOLS/zipalign" -f -p 4 "$OUT/unsigned.apk" "$OUT/aligned.apk"
"$TOOLS/apksigner" sign --ks "$ZWROTNICA_KEYSTORE" --ks-key-alias zwrotnica \
    --ks-pass "file:$ZWROTNICA_KEYSTORE_PASS_FILE" --out "$OUT/Switchyard-${VERSION}.apk" "$OUT/aligned.apk"
"$TOOLS/apksigner" verify --verbose "$OUT/Switchyard-${VERSION}.apk"
"$TOOLS/aapt" dump badging "$OUT/Switchyard-${VERSION}.apk" > "$OUT/badging.txt"
head -8 "$OUT/badging.txt"
