import XCTest

final class DaylistUITests: XCTestCase {
    func testTaskSurvivesRelaunch() {
        let app = XCUIApplication()
        app.launch()
        let web = app.webViews.firstMatch
        let add = web.buttons["Add task"]
        XCTAssertTrue(add.waitForExistence(timeout: 15))
        add.tap()
        let title = "Pick up prints " + String(UUID().uuidString.prefix(5))
        let field = web.textFields["Task name"]
        XCTAssertTrue(field.waitForExistence(timeout: 5))
        field.tap()
        field.typeText(String(title))
        web.buttons["Add"].tap()

        let complete = web.buttons["Complete " + title]
        XCTAssertTrue(complete.waitForExistence(timeout: 5))
        app.terminate()
        app.launch()
        XCTAssertTrue(complete.waitForExistence(timeout: 15))
        complete.tap()
        XCTAssertTrue(web.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Completed'"))
            .firstMatch.waitForExistence(timeout: 5))
    }
}
