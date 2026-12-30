import XCTest

final class GameTests: XCTestCase {
    private func button(_ title: String, in app: XCUIApplication) -> XCUIElement {
        app.webViews.buttons.matching(NSPredicate(format: "label CONTAINS[c] %@", title)).firstMatch
    }
    // WebKit's accessibility hit-testing sometimes synthesizes a tap on the
    // wrong viewport with a nested scrolling document. Touch the actual element
    // centre in the application window, as a player would, not a JS shortcut.
    private func touch(_ element: XCUIElement, in app: XCUIApplication) {
        XCTAssertTrue(element.waitForExistence(timeout: 20), element.debugDescription)
        for _ in 0..<4 where !element.isHittable { app.webViews.firstMatch.swipeUp() }
        XCTAssertTrue(element.isHittable, element.debugDescription)
        let rect = element.frame, window = app.frame
        XCTAssertTrue(window.contains(CGPoint(x: rect.midX, y: rect.midY)))
        app.coordinate(withNormalizedOffset: CGVector(dx: (rect.midX-window.minX)/window.width,
                                                      dy: (rect.midY-window.minY)/window.height)).tap()
    }
    private func capture(_ name: String, _ app: XCUIApplication) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
    func testMainMenuLocalProgressAndPrivateLobby() {
        continueAfterFailure = false
        let app = XCUIApplication()
        app.launchArguments += ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        let settings = button("Settings", in: app)
        XCTAssertTrue(settings.waitForExistence(timeout: 25))
        XCTAssertFalse(button("Sign in with Google", in: app).exists)
        // The slow hosted simulator can expose the AX tree before the first
        // render transaction and its touch delivery have settled.
        Thread.sleep(forTimeInterval: 3)
        capture("main-menu", app)
        touch(settings, in: app)
        let language = button("PL / EN", in: app)
        if !language.waitForExistence(timeout: 10) {
            // A dropped input event on the hosted simulator is retried once,
            // only if the actual menu is still present. No JS or state bypass.
            XCTAssertTrue(settings.isHittable, "Settings or its dialog must be visible")
            capture("settings-retry", app)
            touch(settings, in: app)
        }
        XCTAssertTrue(language.waitForExistence(timeout: 15))
        touch(language, in: app)
        let polish = button("Polski", in: app)
        XCTAssertTrue(polish.waitForExistence(timeout: 8))
        touch(polish, in: app)
        XCTAssertTrue(button("Ustawienia", in: app).waitForExistence(timeout: 15))
        app.terminate()
        app.launch()
        XCTAssertTrue(button("Ustawienia", in: app).waitForExistence(timeout: 20), "Language must persist across process launches")
        touch(button("Samouczek", in: app), in: app)
        let tutorialHint = app.webViews.staticTexts.matching(NSPredicate(format: "label CONTAINS[c] %@", "Pociąg A jedzie do stacji A")).firstMatch
        XCTAssertTrue(tutorialHint.waitForExistence(timeout: 20))
        capture("tutorial-board", app)
        touch(button("Wyjdź z samouczka", in: app), in: app)
        XCTAssertTrue(button("Graj online", in: app).waitForExistence(timeout: 20))
        touch(button("Graj online", in: app), in: app)
        XCTAssertTrue(button("Zagraj wyzwanie dnia", in: app).waitForExistence(timeout: 15))
        XCTAssertTrue(button("Kooperacja na żywo", in: app).exists)
        XCTAssertTrue(button("Nowy pojedynek", in: app).exists)
        capture("private-lobby", app)
        XCTAssertFalse(button("Zaloguj się przez Google", in: app).exists)
        touch(button("Kooperacja na żywo", in: app), in: app)
        XCTAssertTrue(button("Dołącz do kooperacji", in: app).waitForExistence(timeout: 10))
        XCUIDevice.shared.orientation = .landscapeLeft
        let landscapeReady = NSPredicate { _, _ in
            let frame = app.webViews.firstMatch.frame
            return frame.width > frame.height
        }
        let landscape = XCTNSPredicateExpectation(predicate: landscapeReady, object: nil)
        XCTAssertEqual(XCTWaiter.wait(for: [landscape], timeout: 20), .completed)
        // The interface orientation changes before its animation finishes.
        // Capture the settled frame, not the transitional screenshot.
        Thread.sleep(forTimeInterval: 1.5)
        capture("co-op-landscape", app)
        let join = button("Dołącz do kooperacji", in: app)
        XCTAssertTrue(join.waitForExistence(timeout: 10))
        XCTAssertTrue(join.isHittable, "Landscape join must be visible: \(join.frame); web: \(app.webViews.firstMatch.frame)")
        XCUIDevice.shared.orientation = .portrait
    }
}
