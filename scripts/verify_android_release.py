#!/usr/bin/env python3
"""Check exact release package, upload certificate and packed web assets."""
from pathlib import Path
import argparse
import hashlib
import re
import subprocess
import zipfile
from play_release import ROOT, PACKAGE, metadata

CERT = "f8cfc8bc883def99ae6e5348820f4082690229c8588b5606b76efcab01b88e15"
NATIVE = ("play-games-pilot-mode.js", "play-games-backup.js")

def run(*args):
    return subprocess.check_output(args, stderr=subprocess.STDOUT, text=True)

def verify_assets(path, prefix, root=ROOT):
    files = sorted({*root.glob("*.js"), *root.glob("*.css"), *root.glob("postcard-*.webp"), root / "index.html"})
    with zipfile.ZipFile(path) as z:
        names = {x[len(prefix):] for x in z.namelist() if x.startswith(prefix) and not x.endswith("/")}
        assert names == {f.name for f in files} | set(NATIVE), "Unexpected or missing packaged assets"
        assert z.testzip() is None, "Damaged archive"
        for f in files:
            actual = z.read(prefix + f.name)
            if f.name == "index.html":
                extra = [b'<script src="' + n.encode() + b'"></script>' for n in NATIVE]
                actual = b"".join(line for line in actual.splitlines(keepends=True) if line.strip() not in extra)
            assert actual == f.read_bytes(), f"Packaged asset differs: {f.name}"
        for n in NATIVE:
            assert z.read(prefix + n) == (root / "android/play-games-pilot/src/main/assets" / n).read_bytes(), n
    print(f"{path.name}: {len(names)} assets verified")

def verify_apk(apk, sdk_tools):
    version, code, _ = metadata()
    signature = run(str(sdk_tools / "apksigner"), "verify", "--print-certs", str(apk))
    assert re.search(r"Signer #1 certificate SHA-256 digest: " + CERT + r"\b", signature), "Wrong APK signer"
    assert signature.count("certificate SHA-256 digest: ") == 1, "Unexpected APK signers"
    badging = run(str(sdk_tools / "aapt"), "dump", "badging", str(apk))
    assert f"package: name='{PACKAGE}' versionCode='{code}' versionName='{version}'" in badging, "Wrong APK package/version"
    perms = run(str(sdk_tools / "aapt"), "dump", "permissions", str(apk))
    assert [l for l in perms.splitlines() if l.startswith("uses-permission:")] == ["uses-permission: name='android.permission.INTERNET'"], "Unexpected app permissions"
    verify_assets(apk, "assets/")

def verify_aab(aab, java_bin):
    verification = run(str(java_bin / "jarsigner"), "-verify", str(aab))
    assert "jar verified." in verification, "AAB signature not verified"
    signature = run(str(java_bin / "keytool"), "-printcert", "-jarfile", str(aab))
    digests = re.findall(r"SHA256:\s*([0-9A-Fa-f:]+)", signature)
    assert len(digests) == 1 and digests[0].replace(":", "").lower() == CERT, "Wrong AAB signer"
    verify_assets(aab, "base/assets/")

if __name__ == "__main__":
    p = argparse.ArgumentParser()
    p.add_argument("--apk", required=True, type=Path)
    p.add_argument("--aab", type=Path)
    p.add_argument("--sdk-tools", required=True, type=Path)
    p.add_argument("--java-bin", type=Path)
    a = p.parse_args()
    verify_apk(a.apk, a.sdk_tools)
    if a.aab:
        assert a.java_bin, "AAB verification needs Java"
        verify_aab(a.aab, a.java_bin)
    for f in (a.apk, a.aab):
        if f:
            print(hashlib.sha256(f.read_bytes()).hexdigest() + "  " + f.name)
