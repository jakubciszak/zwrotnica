#!/usr/bin/env python3
"""Publish only the established Zwrotnica Alpha track with a short-lived access token."""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import pathlib
import re
import sys
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parents[1]
PACKAGE = "pl.zwrotnica.game"
TRACK = "alpha"
ORIGIN = "https://androidpublisher.googleapis.com"
APP = f"/androidpublisher/v3/applications/{PACKAGE}"
UPLOAD = "/upload" + APP
PUBLISHED = "RELEASE_LIFECYCLE_STATE_PUBLISHED"
IN_REVIEW = "RELEASE_LIFECYCLE_STATE_IN_REVIEW"
TERMINAL_BLOCK = {
    "RELEASE_LIFECYCLE_STATE_NOT_SENT_FOR_REVIEW",
    "RELEASE_LIFECYCLE_STATE_APPROVED_NOT_PUBLISHED",
    "RELEASE_LIFECYCLE_STATE_NOT_APPROVED",
    "RELEASE_LIFECYCLE_STATE_DRAFT",
}

class ReleaseError(RuntimeError):
    pass

def metadata(root: pathlib.Path = ROOT) -> tuple[str, int, list[dict]]:
    manifest = (root / "android/src/main/AndroidManifest.xml").read_text()
    m = re.search(r'package="pl\.zwrotnica\.game"\s+android:versionCode="([1-9]\d*)"\s+android:versionName="(\d+\.\d+\.\d+)"', manifest)
    if not m:
        raise ReleaseError("Expected fixed package and semver in Android manifest")
    code, version = int(m[1]), m[2]
    if (root / "RELEASE_NOTES.md").read_text().splitlines()[0] != f"# Zwrotnica / Switchyard {version}":
        raise ReleaseError("GitHub release notes do not match manifest")
    n = json.loads((root / "android/play-release-notes.json").read_text())
    if set(n) != {"version", "pl", "en-US"} or n["version"] != version:
        raise ReleaseError("Release notes do not match manifest")
    if any(not isinstance(n[k], str) or not n[k].strip() or len(n[k]) > 500 for k in ("pl", "en-US")):
        raise ReleaseError("Release notes are missing or exceed 500 characters")
    return version, code, [{"language": k, "text": n[k]} for k in ("pl", "en-US")]

class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, req, fp, code, msg, headers, newurl):
        raise ReleaseError("Unexpected HTTP redirect; refusing to forward bearer token")

class Play:
    def __init__(self, token: str):
        if not token or "\n" in token or "\r" in token:
            raise ReleaseError("Missing or invalid short-lived access token")
        self.token = token
        self.opener = urllib.request.build_opener(NoRedirect())

    def request(self, method: str, path: str, payload=None, binary: bytes | None = None):
        if not (path.startswith(APP + "/") or path.startswith(UPLOAD + "/")):
            raise ReleaseError("Refusing any Google Play route outside the fixed app")
        headers = {"Authorization": "Bearer " + self.token, "Accept": "application/json"}
        data = None
        if binary is not None:
            data = binary
            headers["Content-Type"] = "application/octet-stream"
        elif payload is not None:
            data = json.dumps(payload).encode()
            headers["Content-Type"] = "application/json"
        req = urllib.request.Request(ORIGIN + path, data=data, headers=headers, method=method)
        try:
            with self.opener.open(req, timeout=120) as res:
                raw = res.read()
            return json.loads(raw) if raw else {}
        except urllib.error.HTTPError as error:
            # Do not echo arbitrary API bodies or tokens; the status is enough to fail closed.
            raise ReleaseError(f"Google Play API {method} returned HTTP {error.code}") from None
        except (urllib.error.URLError, TimeoutError):
            raise ReleaseError(f"Google Play API {method} network error; inspect status before any retry") from None

    def lifecycle(self):
        return self.request("GET", f"{APP}/tracks/{TRACK}/releases").get("releases", [])

def codes_summary(release):
    return [int(a["versionCode"]) for a in release.get("activeArtifacts", [])]

def state_for(releases, code):
    matching = [r for r in releases if code in codes_summary(r)]
    if not matching:
        return None
    if len(matching) != 1 or matching[0].get("track") != TRACK or codes_summary(matching[0]) != [code]:
        raise ReleaseError("Unexpected matching release/artifacts; manual review required")
    return matching[0].get("releaseLifecycleState")

def validate_preflight(releases, code):
    if any(r.get("track") != TRACK for r in releases):
        raise ReleaseError("Unexpected track returned by Google Play")
    if any(r.get("releaseLifecycleState") != PUBLISHED for r in releases):
        raise ReleaseError("Existing draft, pending review or rejected release: stop without replacing it")
    if len(releases) != 1 or len(codes_summary(releases[0])) != 1:
        raise ReleaseError("Expected exactly one existing Alpha release/artifact")
    prior = codes_summary(releases[0])[0]
    if prior >= code:
        raise ReleaseError("Refusing to downgrade or overwrite an existing version")
    return prior

def approved_pending_supersession(releases, version, code):
    # One-time owner approval: 0.9.13 may replace ONLY the unsent 0.9.12 Alpha.
    # No general permission to replace drafts, rejected releases or active review.
    if (version, code) != ("0.9.13", 44):
        return False
    pairs = []
    for r in releases:
        codes = codes_summary(r)
        if r.get("track") != TRACK or len(codes) != 1:
            return False
        pairs.append((codes[0], r.get("releaseLifecycleState")))
    unsent = (43, "RELEASE_LIFECYCLE_STATE_NOT_SENT_FOR_REVIEW")
    return pairs == [unsent] or (len(pairs) == 2 and set(pairs) == {(41, PUBLISHED), unsent})

def publish(api, version, code, notes, aab: bytes):
    if code < 42 or not re.fullmatch(r"\d+\.\d+\.\d+", version):
        raise ReleaseError("Unexpected release version")
    digest = hashlib.sha256(aab).hexdigest()
    summaries = api.lifecycle()
    existing = state_for(summaries, code)
    if existing in (PUBLISHED, IN_REVIEW):
        # No writes on retry. Only a separate published status can establish availability.
        return existing
    superseding = approved_pending_supersession(summaries, version, code)
    prior = 43 if superseding else validate_preflight(summaries, code)
    edit = api.request("POST", APP + "/edits", payload={}).get("id", "")
    if not re.fullmatch(r"[A-Za-z0-9_-]+", edit):
        raise ReleaseError("Missing or malformed edit ID")
    ep = f"{APP}/edits/{edit}"
    commit_started = False
    try:
        track = api.request("GET", f"{ep}/tracks/{TRACK}")
        releases = track.get("releases", [])
        if track.get("track") != TRACK or len(releases) != 1 or (
            releases[0].get("status") != "completed" or
            releases[0].get("versionCodes") != [str(prior)] or
            releases[0].get("countryTargeting") or releases[0].get("userFraction") or
            (superseding and releases[0].get("name") != "0.9.12")
        ):
            raise ReleaseError("Alpha changed, or has staged/country-targeted rollout; stop")
        bundles = api.request("GET", f"{ep}/bundles").get("bundles", [])
        existing_bundles = [b for b in bundles if b.get("versionCode") == code]
        if existing_bundles:
            if len(existing_bundles) != 1 or existing_bundles[0].get("sha256") != digest:
                raise ReleaseError("Version code already used with a different bundle; stop")
        else:
            uploaded = api.request("POST", f"{UPLOAD}/edits/{edit}/bundles?uploadType=media", binary=aab)
            if uploaded.get("versionCode") != code or uploaded.get("sha256") != digest:
                raise ReleaseError("Play upload hash/version code mismatch")
        release = {"name": version, "versionCodes": [str(code)], "releaseNotes": notes, "status": "completed"}
        updated = api.request("PUT", f"{ep}/tracks/{TRACK}", payload={"track": TRACK, "releases": [release]})
        if updated.get("track") != TRACK or len(updated.get("releases", [])) != 1:
            raise ReleaseError("Unexpected track update response")
        actual = updated["releases"][0]
        if actual.get("versionCodes") != [str(code)] or actual.get("status") != "completed":
            raise ReleaseError("Unexpected release state in edit")
        api.request("POST", ep + ":validate", payload={})
        # Never cancel another review. The API defaults to cancellation if this explicit option is omitted.
        commit_started = True
        # Staging an expressly approved unsent replacement must not send any
        # other pending Console changes for review. Owner can inspect the new
        # exact Alpha version in Publishing overview. Never cancel an active review.
        commit_query = ":commit?changesInReviewBehavior=ERROR_IF_IN_REVIEW"
        if superseding:
            commit_query += "&changesNotSentForReview=true"
        api.request("POST", ep + commit_query, payload={})
        return state_for(api.lifecycle(), code) or "SUBMITTED_PENDING_STATUS"
    finally:
        # A failed/ambiguous commit may have succeeded. Do not retry or discard it.
        if not commit_started:
            try:
                api.request("DELETE", ep)
            except ReleaseError:
                print("Could not discard uncommitted edit; no commit was attempted", file=sys.stderr)

def main():
    p = argparse.ArgumentParser()
    p.add_argument("--aab", type=pathlib.Path)
    p.add_argument("--sha256")
    p.add_argument("--publish", action="store_true")
    p.add_argument("--wait-seconds", type=int, default=0)
    p.add_argument("--status-file", type=pathlib.Path)
    args = p.parse_args()
    version, code, notes = metadata()
    api = Play(os.environ.get("GOOGLE_PLAY_ACCESS_TOKEN", ""))
    if args.publish:
        if not args.aab or not args.sha256 or not re.fullmatch(r"[a-f0-9]{64}", args.sha256):
            raise ReleaseError("Publishing requires the exact verified AAB and digest")
        data = args.aab.read_bytes()
        if hashlib.sha256(data).hexdigest() != args.sha256:
            raise ReleaseError("Local AAB checksum mismatch")
        current = publish(api, version, code, notes, data)
    else:
        current = state_for(api.lifecycle(), code) or "NOT_PRESENT"
    deadline = time.monotonic() + min(max(args.wait_seconds, 0), 900)
    while current != PUBLISHED and current not in TERMINAL_BLOCK and time.monotonic() < deadline:
        time.sleep(min(20, max(0, deadline - time.monotonic())))
        current = state_for(api.lifecycle(), code) or "SUBMITTED_PENDING_STATUS"
    status = {"package": PACKAGE, "track": TRACK, "version": version, "code": code, "state": current}
    if args.status_file:
        args.status_file.write_text(json.dumps(status, sort_keys=True) + "\n")
    print(json.dumps(status, sort_keys=True))
    if args.publish and current in TERMINAL_BLOCK:
        raise ReleaseError("Play requires manual attention; nothing else will be changed")

if __name__ == "__main__":
    try:
        main()
    except ReleaseError as exc:
        print(str(exc), file=sys.stderr)
        sys.exit(1)
