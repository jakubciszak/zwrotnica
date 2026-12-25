#!/usr/bin/env bash
# Build the Play Games-enabled store package with the same durable upload key.
set -euo pipefail
cd "$(dirname "$0")"
: "${ANDROID_HOME:?Set ANDROID_HOME}"
: "${ZWROTNICA_KEYSTORE:?Set the existing upload keystore path}"
: "${ZWROTNICA_KEYSTORE_PASS_FILE:?Set the existing private password file path}"
: "${PGS_PROJECT_ID:?Explicitly set the verified Play Games project ID}"
[[ "$PGS_PROJECT_ID" =~ ^[1-9][0-9]{0,19}$ ]] || { echo 'Invalid real Play Games project ID' >&2; exit 1; }
VERSION="$(sed -n 's/.*android:versionName="\([^" ]*\)".*/\1/p' src/main/AndroidManifest.xml)"
[[ "$VERSION" =~ ^[0-9]+\.[0-9]+\.[0-9]+$ ]]
"${GRADLE:-gradle}" -p play-games-pilot :assembleRelease :bundleRelease -PstoreBuild=true -PpgsProjectId="$PGS_PROJECT_ID" --no-daemon
mkdir -p build
cp play-games-pilot/build/outputs/apk/release/SwitchyardPlayGamesPilot-release.apk "build/Switchyard-$VERSION.apk"
cp play-games-pilot/build/outputs/bundle/release/SwitchyardPlayGamesPilot-release.aab "build/Switchyard-$VERSION.aab"
TOOLS="${ANDROID_BUILD_TOOLS:-$ANDROID_HOME/build-tools/36.0.0}"
"$TOOLS/apksigner" verify --verbose "build/Switchyard-$VERSION.apk"
"$TOOLS/aapt" dump badging "build/Switchyard-$VERSION.apk" > build/badging.txt
head -8 build/badging.txt
