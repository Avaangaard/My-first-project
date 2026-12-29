import Foundation

enum SchoolHubAppGroup {
    static let identifier = "group.ru.schoolhub.shared"
    static let snapshotKey = "schoolhub.widget.snapshot.v1"
}

struct WidgetLesson: Codable, Hashable, Identifiable {
    let id: String
    let lessonNumber: Int
    let subject: String
    let room: String?
    let startsAt: Date
    let endsAt: Date
    let status: String

    var isCancelled: Bool { status == "cancelled" }
}

struct WidgetSnapshot: Codable {
    let className: String
    let updatedAt: Date
    let lessons: [WidgetLesson]

    static var empty: WidgetSnapshot {
        WidgetSnapshot(className: "School Hub", updatedAt: .now, lessons: [])
    }
}

enum WidgetSnapshotStore {
    static func save(_ snapshot: WidgetSnapshot) {
        guard let defaults = UserDefaults(suiteName: SchoolHubAppGroup.identifier),
              let data = try? JSONEncoder().encode(snapshot) else { return }
        defaults.set(data, forKey: SchoolHubAppGroup.snapshotKey)
    }

    static func load() -> WidgetSnapshot {
        guard let defaults = UserDefaults(suiteName: SchoolHubAppGroup.identifier),
              let data = defaults.data(forKey: SchoolHubAppGroup.snapshotKey),
              let snapshot = try? JSONDecoder().decode(WidgetSnapshot.self, from: data) else {
            return .empty
        }
        return snapshot
    }

    static func clear() {
        UserDefaults(suiteName: SchoolHubAppGroup.identifier)?
            .removeObject(forKey: SchoolHubAppGroup.snapshotKey)
    }
}

enum NextLessonResolver {
    struct Result {
        let lesson: WidgetLesson
        let isCurrent: Bool
    }

    static func currentOrNext(in lessons: [WidgetLesson], at date: Date) -> Result? {
        let valid = lessons
            .filter { !$0.isCancelled }
            .sorted { $0.startsAt < $1.startsAt }

        if let current = valid.first(where: { $0.startsAt <= date && date < $0.endsAt }) {
            return Result(lesson: current, isCurrent: true)
        }

        guard let next = valid.first(where: { $0.startsAt > date }) else { return nil }
        return Result(lesson: next, isCurrent: false)
    }
}
