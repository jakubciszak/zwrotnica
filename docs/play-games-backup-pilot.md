# Google Play Games backup pilot (NOT included in release builds)

The purpose is to evaluate cloud campaign recovery for mixed-age players
without creating a child account in the Switchyard API or exposing a ranked
profile. The current 0.8.8 family mode continues to work without sign-in.
No Play Games SDK is included in the standard shell build or public website.

## Current pilot
- Separate debug package `pl.zwrotnica.game.pgspilot`; it cannot replace the
  store app or touch its saved data. No valid PGS project ID by default.
- Google Play Games SDK 22.1.0, profile creation prompt suppressed. The SDK's automatic
  initializer provider is removed in **this pilot**; the Application uses the
  documented explicit initializer only with a configured project ID. The
  SDK can still automatically authenticate an account when initialized; the
  suppression flag suppresses profile creation, not all data processing.
- This pilot has no age question. The native Play Games entry point is optional,
  visible irrespective of previous age, and sign-in is delegated to Google.
  No custom server account, public profile, or global rankings are accessible
  (all ages use family-only guest online features). The older account-backed
  native bridge and WebView API routes are also disabled in the pilot.
  Existing local age information and old account data are not changed.
- Pilot.2 automatically loads committed campaign progress on authenticated launch
  and saves changed progress using one named slot. Only canonical PL/GB/US
  campaign data is serialized. No raw player ID, email, driver name, avatar,
  birth date, session/duel token or unrelated settings leave the local bridge.
  A local hash binds automatic operations to the originally connected Play Games
  profile; a profile change stops sync rather than uploading another player's
  progress. The server still receives no Play Games identity or token.
- The first automatic load uses the latest existing manual checkpoint when no
  automatic slot exists; all manual checkpoints remain recoverable. The native
  bridge force-refreshes metadata, rejects stale results, opens with manual SDK
  conflict policy and checks exact observed slot bytes before committing. No
  interactive sign-in is initiated by automatic operations. Commit acceptance
  means locally queued, not proof of remote visibility. No snapshot is auto-deleted.
- Compatible PL/GB/US campaign saves merge; incompatible layouts/purchases stop
  automatic sync with an explicit recovery status. A fresh device restores at
  the idle main menu; active/paused boards and open dialogs are not replaced.
  Missing countries are retained and empty local progress cannot replace a
  developed campaign. Storage failure leaves the local save or rollback intact.
  Previous manual restore/recovery remains under advanced recovery options, with
  up to four archived local copies and explicit deletion. No automatic eviction.
- The normal HTML, release build and web game do not include either pilot
  script, the account button or the SDK. Gradle injects the pilot scripts only
  into this distinct debug application. A browser integration test mocks the
  Android port; it does not fake real authentication or call Google.
- The isolated pilot needs its own registered test package and credential,
  not the production app's signing certificate or package. Never install a
  build with production application ID and a higher test code.

## Build and verification
From the repository, using the Android SDK 36, JDK 21, Gradle 9.3.1:
```sh
gradle -p android/play-games-pilot :assembleDebug
```
This builds an inert placeholder pilot (project id 0). Do not configure or
launch with a real project ID until the review below is completed. For an
authorized adult test only, link the pilot package and debug signing
fingerprint using an authorized test PGS project, enable Saved Games, add
the adult tester, then build with `-PpgsProjectId=<verified project ID>`.
No private keys or tokens belong in the repository.

## Gates before enabling for younger players
1. The developer's Google Play Console setup is incomplete (target audience,
   9+ legal declaration, Data safety and current IARC review). On 24 December
   the Grow overview showed the app setup is incomplete and displayed no PGS
   setup option. Do not select false age answers or submit the legal declaration
   to unlock a menu.
2. Confirm that PGS v2 and Saved Games usage for supervised minors in a
   mixed-audience game satisfies the Families SDK/API policy, including whether
   the SDK is approved for the exact child use and what separate parental
   consent, deletion and revocation path is required. A parent-approved
   Google profile establishes access to Play Games; it does not independently
   establish consent to the developer's processing. Seek Google's written
   clarification if the policy text is not sufficient. No independent legal
   conclusion is made here.
3. Recheck SDK automatic collection and merged manifest, Google account data
   and permissions, local and remote retention, and update the privacy / Data
   safety / IARC declarations truthfully. Provide the deletion and withdrawal
   flow with real tested behavior. No advertising or public child profiles.
4. Use the actual authorized adult prototype and then, once child eligibility
   and the relevant consent have been established, a parent-approved supervised
   test account on Play-supported Android. Test no-profile / cancelled
   sign-in / revoked consent / profile switch / offline / actual cloud retrieval
   on second device. Verify no account-backed traffic to Switchyard or
   unnecessary Google scopes. Test migration and compare the real SDK's network
   behavior and result semantics. Pilot.2 implements automatic sync for the authorized adult test only; verify real second-device restore, pending writes, account switching and conflict behavior before production.
5. Keep existing 0.8.8 release and data untouched; merge or ship a production
   implementation only after the eligibility, consent and test gates pass.

Primary documentation:
- https://support.google.com/families/answer/7103028
- https://developer.android.com/games/pgs/android/android-signin
- https://developer.android.com/games/pgs/android/saved-games
- https://developers.google.com/android/reference/com/google/android/gms/games/SnapshotsClient
- https://developers.google.com/terms/api-services-user-data-policy
- https://support.google.com/googleplay/android-developer/answer/9893335
- https://support.google.com/googleplay/android-developer/answer/10787469

## Specialist response and current policy gates (25 Dec 2026)

Play Developer Support confirmed that parents can
approve/revoke the supervised Play Games profile in Family Link; games must
remain playable without sign-in. Google does not offer prior design approval.
The response did not confirm the exact v2 Saved Games child use.

The [Google API data policy](https://developers.google.com/terms/api-services-user-data-policy)
permits optional Google sign-in or PGS in genuinely mixed-audience apps if
the application is otherwise fully accessible. The separate
[Families requirements](https://support.google.com/googleplay/android-developer/answer/9893335)
say unapproved SDKs/APIs must operate behind a neutral age screen or not collect
children's data. [Families data practices](https://support.google.com/googleplay/android-developer/answer/11043825)
count off-device transfers to third parties, not only our server. The
[PGS platform authentication docs](https://developer.android.com/games/pgs/platform-authentication)
document automatic authentication of an existing profile at launch.
The suppression flag prevents the profile-creation prompt, not authentication.
[Google Play services data disclosure](https://developers.google.com/android/guides/play-data-disclosure)
covers core base, basement, tasks, OSS licenses only, not the Games v2 SDK.
Do not claim no collection by extrapolating from those libraries.

For an age-free production model, preserve the pilot's family-only approach
to server capabilities or separately verify any optional rankings with child
data and parent controls. The developer's privacy/Data safety statements must
cover platform authorization, the Google checkpoint payload, and retention.
Verify the exact SDK's approved use, dependencies/permissions and consent
including cold start, decline, revocation, offline and actual second-device
restore on an authorized test build before enabling the child path.

## Legacy local handoff (same-storage upgrade fixture)

If the prior game-server backup is enabled, the pilot displays a reversible
handoff only for this installation. The local opt-in value is parked and
verified before clearing the active setting. This is an explicit user choice.
A player can cancel without changing storage or restore the exact previous
setting; neither action contacts the server, edits authentication data,
deletes the previous server copy, changes rankings, or changes any campaign
or Tourist progress. A conflicting or changed local setting is never silently
overwritten. The previous account-backed product and rankings are unchanged.

If previous conflict recovery copies exist on this device under the exact
old opted-in alias, the pilot shows the country and index, not the alias or
credentials. Previewing a previous local copy and restoring after the old
setting has been paused uses the same canonical validation and protected
local recovery as normal Play Games restores. Restoring a legacy local copy
changes only its chosen country's regular campaign, preserves the existing
all-country campaign checkpoint in the local recovery list, and does not
remove the older local copy. Tourist data and other local settings stay
separate. No remote legacy copy is downloaded or deleted in this pilot;
re-access to the previous server copy is a separate authenticated migration
path, not part of this test. Fresh installations have no handoff UI.

The mobile browser fixture starts from the ordinary 0.8.8 asset entry point,
seeds a valid existing opt-in and regular/Tourist saves for PL, GB and US,
and reloads the same origin with the pilot assets. It verifies cancel and
confirm, reversibility, local recovery, all preserved keys, no account API
traffic, and mocked native checkpoints. This does not substitute for a real
Android same-signed-package upgrade or real Google authentication test.

## Store-package candidate 0.9.0 (25 Dec 2026)

Pilot.2 was accepted by the adult owner after actual sign-in and sync on his phone.
The candidate merges its changes onto 0.8.9, retaining the proportional operative
crane and all other assets. A `-PstoreBuild=true` Gradle build uses
`pl.zwrotnica.game`, version 0.9.0/code31, and the same WebView origin and user
data path. The default isolated pilot remains a separate package. Use
`android/build-store.sh` with the verified PGS project ID and existing upload
signing key. The web game and older account APIs are untouched; this Android
build continues the private family-only mode rather than creating a ranked
server account. The update feed remains available only as an explicit GET in
the store package.

Play Games sync may be paused; managing Google saves pauses sync before opening
the picker (to avoid recreating deleted saves). The privacy screen, public policy
and deletion page distinguish this native version from browser/legacy accounts.
Google's SDK-specific disclosure at https://developer.android.com/games/pgs/data-collection
(2026-12-11) explicitly describes automatic gamer identity, analytics and
diagnostics collection and saved-game progress. The Data safety declaration
must include these, and must cover old still-distributed versions too; don't
claim only user-triggered transfers. The native bridge keeps the player ID hash
locally, with no server account, profile or friend/leaderboard API. The new
permission set remains INTERNET only. A Google-confirmed closed test review for
0.8.9 is not approval of this SDK integration. For actual store verification,
use the Play-signed artifact and authorized adult profile; confirm same-package
upgrade, real cross-device restoration, and review Families eligibility before
publishing to the mixed-age audience. No false age or compliance declaration.
