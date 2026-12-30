import XCTest

final class GameTests: XCTestCase {
    private func button(_ title: String, in app: XCUIApplication) -> XCUIElement {
        app.webViews.buttons.matching(NSPredicate(format: "label CONTAINS[c] %@", title)).firstMatch
    }
    private func capture(_ name: String, _ app: XCUIApplication) {
        let attachment = XCTAttachment(screenshot: app.screenshot())
        attachment.name = name
        attachment.lifetime = .keepAlways
        add(attachment)
    }
    func testMainMenuLocalProgressAndPrivateLobby() {
        let app = XCUIApplication()
        app.launchArguments += ["-AppleLanguages", "(en)", "-AppleLocale", "en_US"]
        app.launch()
        let settings = button("Settings", in: app)
        XCTAssertTrue(settings.waitForExistence(timeout: 25))
        XCTAssertFalse(button("Sign in with Google", in: app).exists)
        capture("main-menu", app)
        settings.tap()
        let language = button("PL / EN", in: app)
        XCTAssertTrue(language.waitForExistence(timeout: 8))
        language.tap()
        let polish = button("Polski", in: app)
        XCTAssertTrue(polish.waitForExistence(timeout: 8))
        polish.tap()
        XCTAssertTrue(button("Ustawienia", in: app).waitForExistence(timeout: 15))
        app.terminate()
        app.launch()
        XCTAssertTrue(button("Ustawienia", in: app).waitForExistence(timeout: 20), "Language must persist across process launches")
        button("Graj online", in: app).tap()
        XCTAssertTrue(button("Zagraj wyzwanie dnia", in: app).waitForExistence(timeout: 15))
        XCTAssertTrue(button("Kooperacja na żywo", in: app).exists)
        XCTAssertTrue(button("Nowy pojedynek", in: app).exists)
        capture("private-lobby", app)
        XCTAssertFalse(button("Zaloguj się przez Google", in: app).exists)
        button("Kooperacja na żywo", in: app).tap()
        XCTAssertTrue(button("Dołącz do kooperacji", in: app).waitForExistence(timeout: 10))
        XCUIDevice.shared.orientation = .landscapeLeft
        XCTAssertTrue(button("Dołącz do kooperacji", in: app).exists)
        capture("co-op-landscape", app)
        XCUIDevice.shared.orientation = .portrait
    }
}
