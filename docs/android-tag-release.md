# Android release from a protected tag

The public source repo and GitHub Pages remain public. Normal PR/main pushes run
the game tests and disposable Android build (no protected release key).
They do not create an Android release or submit anything to Google Play.

## Prepare a release
1. Bump `android/src/main/AndroidManifest.xml` versionCode and versionName,
   insert the matching latest entry in `game.js` releaseHistory, update
   `RELEASE_NOTES.md` and `android/play-release-notes.json` (PL and en-US,
   each max 500 characters). Preserve the previous user save schema and existing
   platform configuration. Merge only after all CI passes.
2. The verified GitHub owner creates **one new, immutable** `android-vX.Y.Z`
   tag on the reviewed main commit, e.g. `git tag -a android-v0.9.12 -m '0.9.12'`
   and `git push origin refs/tags/android-v0.9.12`. Do not reuse, force-update
   or delete old tags. The tags through 0.9.11 are historical and cannot enter
   the new pipeline. The owner-only tag creation and immutable tag rulesets
   are enforced by GitHub.
3. Tag CI repeats the full normal suite, validates tag/version and main
   ancestry, and only then releases. The protected job signs with the existing
   upload certificate, verifies the APK/AAB contents and uploads only the APK
   and checksum to GitHub Releases. No AAB is published or transferred as a
   public Actions artifact. The old release-manifest JSON is historical and
   should not be used for new releases. No new keystore is generated.
4. The same tag-only job exchanges GitHub OIDC for an Android Publisher scoped
   short-lived Google service account token. It sends exactly that signed AAB
   to the existing closed **alpha** track, never production or another app.
   It verifies the returned upload version/hash, validates the edit and
   commits with `changesInReviewBehavior=ERROR_IF_IN_REVIEW` rather than
   canceling an existing review. Ensure the Play publishing overview has no
   unrelated unsent changes before a release. Pending review, ambiguous
   state, an existing mismatched bundle, an unexpected track or staged rollout
   are explicit stop conditions. Never manually retry a failed commit without
   checking state. The API returns a review lifecycle state, not necessarily
   availability. Only the exact published lifecycle state means availability;
   the live app's update feed must be advanced only after that confirmation.

## Trust boundaries
- `android-signing` environment is a single **tag** rule `android-v*`. No
  branch or PR can access it. The original encrypted PKCS12 and its password
  are stored only as environment secrets `ZWROTNICA_KEYSTORE_BASE64`,
  `ZWROTNICA_KEYSTORE_PASSWORD`; the runner uses a private temp directory
  deleted after signing. The expected certificate is pinned in the verification
  script. Do not copy these values into repo-level secrets or files.
- WIF binds the immutable repo and owner IDs, owner actor, push event,
  android-v tag, exact release workflow path and protected environment claim.
  Only a dedicated Play publishing service account is impersonable, with no
  project roles or service account JSON key. Its Google Play permissions
  should be app-specific (`pl.zwrotnica.game`), read and release to testing tracks
  only. No account-wide, production, financial or other-app permission.
- The GitHub protected job downloads trusted pinned actions; it does not
  persist checkout credentials or upload protected files as artifacts.
- A release that has already published is never overwritten. A failed
  Play submission does not remove a valid GitHub release. Diagnose the
  actual Play status and rerun rather than retagging. Review status can take
  longer than the workflow polling window; the summary is truthful.

This workflow intentionally does not auto-update the server's published Play
release feed from a GitHub tag or from a submitted review. Only confirmed
published Alpha availability can advance that separate feed.
