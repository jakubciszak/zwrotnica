# Private campaign preview (Android Play Games store build)

This developer-only local preview is intentionally distinct from normal and Tourist campaign progression. It uses actual campaign geometry v3 and game mechanics, including signals, stations and cargo, without manufacturing earlier wins or saving rewards, records, or new campaign progress. The current country is selected from the ordinary menu. Exiting returns to ordinary saved progression.

## Access

The Play Games SDK does not expose a Google email address. A private, high-entropy pairing code binds the authenticated Play Games player to the current installation. The Android store variant checks the code in its native process against a SHA-256 digest and rechecks the same authenticated player before committing a one-time local binding. The persisted binding is a local player fingerprint; the raw code, player ID, email and pairing data are never passed to JavaScript, the game server, Google backups or rankings. The WebView receives only a capability boolean. The standard APK and web game do not receive that capability. The local gate is a convenience for development, not a server authorization boundary.

The pairing entry is deliberately undisclosed in the regular UI. Once paired, only that authenticated Play Games player gets the separate route-preview button in Settings. Signing out, switching players, or leaving the foreground revokes it; on resume a valid matching player regains access. Pairing is per installation, and the secret must remain private.

## Verification

The mock-native browser tests cover denial when signed out or non-store, hidden enrollment, native capability-only enablement, account loss, all route selection, a real signal board and an unchanged campaign save after simulated victory. Native Android compilation is required before release. Actual account enrollment is a manual check for the owner on the installed, signed store update.
