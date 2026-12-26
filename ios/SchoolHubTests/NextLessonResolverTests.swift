import XCTest
@testable import SchoolHub

final class NextLessonResolverTests: XCTestCase {
    private func lesson(
        _ id: String,
        start: TimeInterval,
        end: TimeInterval,
        status: String = "scheduled"
    ) -> WidgetLesson {
        let base = Date(timeIntervalSince1970: 1_800_000_000)
        return WidgetLesson(
            id: id,
            lessonNumber: 1,
            subject: id,
            room: nil,
            startsAt: base.addingTimeInterval(start),
            endsAt: base.addingTimeInterval(end),
            status: status
        )
    }

    func testReturnsCurrentLessonWhenTimeIsInsideInterval() {
        let current = lesson("current", start: 100, end: 200)
        let next = lesson("next", start: 300, end: 400)

        let result = NextLessonResolver.currentOrNext(
            in: [next, current],
            at: current.startsAt.addingTimeInterval(30)
        )

        XCTAssertEqual(result?.lesson.id, "current")
        XCTAssertEqual(result?.isCurrent, true)
    }

    func testReturnsNextLessonWhenBetweenLessons() {
        let first = lesson("first", start: 100, end: 200)
        let next = lesson("next", start: 300, end: 400)

        let result = NextLessonResolver.currentOrNext(
            in: [first, next],
            at: first.endsAt.addingTimeInterval(1)
        )

        XCTAssertEqual(result?.lesson.id, "next")
        XCTAssertEqual(result?.isCurrent, false)
    }

    func testIgnoresCancelledLessons() {
        let cancelled = lesson("cancelled", start: 100, end: 200, status: "cancelled")
        let next = lesson("next", start: 300, end: 400)

        let result = NextLessonResolver.currentOrNext(
            in: [cancelled, next],
            at: cancelled.startsAt
        )

        XCTAssertEqual(result?.lesson.id, "next")
        XCTAssertEqual(result?.isCurrent, false)
    }

    func testLessonIsCurrentAtExactStartTime() {
        let lesson = lesson("starts-now", start: 100, end: 200)

        let result = NextLessonResolver.currentOrNext(
            in: [lesson],
            at: lesson.startsAt
        )

        XCTAssertEqual(result?.lesson.id, "starts-now")
        XCTAssertEqual(result?.isCurrent, true)
    }

    func testLessonIsNotCurrentAtExactEndTime() {
        let lesson = lesson("just-ended", start: 100, end: 200)

        let result = NextLessonResolver.currentOrNext(
            in: [lesson],
            at: lesson.endsAt
        )

        XCTAssertNil(result)
    }

    func testReturnsNilWhenNoFutureLessonExists() {
        let ended = lesson("ended", start: 100, end: 200)

        let result = NextLessonResolver.currentOrNext(
            in: [ended],
            at: ended.endsAt
        )

        XCTAssertNil(result)
    }
}
