# Google Play Games backup pilot (NOT included in release builds)

The purpose is to evaluate cloud campaign recovery for mixed-age players
without creating a child account in the Switchyard API or exposing a ranked
profile. The current 0.7.4 family mode continues to work without sign-in.
No Play Games SDK is included in the standard shell build or public website.

## Current pilot
- Separate debug package `pl.zwrotnica.game.pgspilot`; it cannot replace the
  store app or touch its saved data. No valid PGS project ID by default.
- Android SDK 22.1.0, profile creation prompt suppressed. The SDK's automatic
  initializer provider is removed in **this pilot**; the Application uses the
  documented explicit initializer only with a configured project ID. The
  SDK can still automatically authenticate an account when initialized; the
  suppression flag suppresses profile creation, not all data processing.
- Manual create/restore. Only canonical PL/GB/US campaign data is serialized.
  No server auth code, account/Player ID, driver name, avatar, birth date,
  session/duel token, profile or other game settings. No leaderboard, friends,
  achievements, Recall API or custom server traffic for this feature.
- Each save is a new uniquely named checkpoint. A successful commit means
  Google accepted the local copy for background sync; it does not prove a
  remote copy is already visible. The Google picker allows selection/deletion;
  the app never automatically selects or deletes a cloud snapshot.
- Review a selected save before import. Compatible saves merge; if layouts
  conflict, use the selected copy and archive the previous version locally.
  Never overwrite a missing country. No write when the local save changed
  after the picker opened or the older game-server backup was enabled.
  Restoration requires the main menu. Up to four previous local copies are
  kept; explicit local recovery swaps versions, rather than silently evicting.
- The ordinary build includes the inert UI adapter only (no SDK, no native
  channel and a hidden card). A browser integration test mocks the Android
  port; it does not fake real authentication or call Google.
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
   behavior and result semantics. Make automatic sync a separate step, with
   explicit opt-in and account-bound conflict handling, after these gates.
5. Keep existing 0.7.4 release and data untouched; merge or ship a production
   implementation only after the eligibility, consent and test gates pass.

Primary documentation:
- https://support.google.com/families/answer/7103028
- https://developer.android.com/games/pgs/android/android-signin
- https://developer.android.com/games/pgs/android/saved-games
- https://developers.google.com/android/reference/com/google/android/gms/games/SnapshotsClient
- https://developers.google.com/terms/api-services-user-data-policy
- https://support.google.com/googleplay/android-developer/answer/9893335
- https://support.google.com/googleplay/android-developer/answer/10787469
