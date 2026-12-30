# Zwrotnica / Switchyard for iPhone and iPad
The iOS 17+ target uses the same bundled source assets as Android and the web.
No Cordova/Capacitor package, third-party SDK, remote game shell, ads, account or Apple credentials are required for simulator builds.

## Build
Install full Xcode (Command Line Tools are insufficient), install an iOS simulator runtime, then open `ios/Switchyard.xcodeproj`. Select the Switchyard scheme and an iPhone or iPad simulator, and Run or Test. Alternatively:
```sh
xcodebuild -project ios/Switchyard.xcodeproj -scheme Switchyard -destination 'platform=iOS Simulator,name=iPhone 16' CODE_SIGNING_ALLOWED=NO test
```
Choose an available device from `xcrun simctl list devices available` if needed. The GitHub Actions iOS workflow builds and runs XCUITest without a developer team/signing account. App assets are copied directly from repository source during build. The simulator app is not an IPA for real devices.

## Behavior
- Native UIKit safe-area layout in portrait and landscape, persistent WKWebView local data at stable `switchyard://game` origin. Existing gestures, sound and game engine retained. App pauses when backgrounded.
- Both Polish and English, including localized home-screen display name.
- Local campaign progress, collection, workshop, tourist and practice mode. Bundled postcards remain available offline; remote postcard updates are not enabled for this target.
- Anonymous daily challenge, private duel and co-op via an exact family HTTPS route allowlist. No Google or Apple backed account, age screen, public ranking or cloud sync. Native clipboard copies only known room codes or canonical HTTPS invitations, expiring in two hours. Incoming HTTPS invitations currently open the browser game; iOS players can paste their room code into the app. No unverified URL schemes or associated-domain entitlements.
- Universal link activation is a separate signed release step: confirm Apple team/App ID, enable Associated Domains, publish a verified apple-app-site-association on the invitation domain. See https://developer.apple.com/documentation/xcode/supporting-associated-domains and https://developer.apple.com/documentation/xcode/supporting-universal-links-in-your-app.
- Before TestFlight or App Store distribution, verify native simulator and real devices, privacy labels/policy against actual data use, deployment target, age rating, associated domains and Apple signing. App Store Connect and Developer Program enrollment are not part of this source-only setup.
