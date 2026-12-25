import ActivityKit
import SwiftUI
import WidgetKit

struct SchoolHubScheduleEntry: TimelineEntry {
    let date: Date
    let snapshot: WidgetSnapshot
}

struct SchoolHubScheduleProvider: TimelineProvider {
    func placeholder(in context: Context) -> SchoolHubScheduleEntry {
        SchoolHubScheduleEntry(date: .now, snapshot: sampleSnapshot())
    }

    func getSnapshot(in context: Context, completion: @escaping (SchoolHubScheduleEntry) -> Void) {
        completion(SchoolHubScheduleEntry(date: .now, snapshot: WidgetSnapshotStore.load()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<SchoolHubScheduleEntry>) -> Void) {
        let snapshot = WidgetSnapshotStore.load()
        let now = Date()
        var dates = [now]
        for lesson in snapshot.lessons where lesson.endsAt > now {
            if lesson.startsAt > now { dates.append(lesson.startsAt) }
            dates.append(lesson.endsAt)
        }
        dates = Array(Set(dates)).sorted()
        let entries = dates.map { SchoolHubScheduleEntry(date: $0, snapshot: snapshot) }
        let refresh = Calendar.current.date(byAdding: .hour, value: 3, to: now) ?? now.addingTimeInterval(10_800)
        completion(Timeline(entries: entries, policy: .after(refresh)))
    }

    private func sampleSnapshot() -> WidgetSnapshot {
        let start = Date.now.addingTimeInterval(3600)
        let lesson = WidgetLesson(
            id: "sample",
            lessonNumber: 1,
            subject: "Следующий урок",
            room: "—",
            startsAt: start,
            endsAt: start.addingTimeInterval(2400),
            status: "scheduled"
        )
        return WidgetSnapshot(className: "School Hub", updatedAt: .now, lessons: [lesson])
    }
}

struct SchoolHubScheduleWidgetView: View {
    @Environment(\.widgetFamily) private var family
    let entry: SchoolHubScheduleEntry

    private var result: NextLessonResolver.Result? {
        NextLessonResolver.currentOrNext(in: entry.snapshot.lessons, at: entry.date)
    }

    var body: some View {
        Group {
            switch family {
            case .systemSmall:
                small
            case .systemLarge, .systemExtraLarge:
                large
            default:
                medium
            }
        }
        .containerBackground(.background, for: .widget)
        .widgetURL(URL(string: "schoolhub://schedule"))
    }

    private var small: some View {
        VStack(alignment: .leading, spacing: 7) {
            header
            if let result {
                lessonTitle(result)
                Spacer(minLength: 0)
                countdown(result)
            } else {
                Spacer()
                Text("Уроков больше нет").font(.caption).foregroundStyle(.secondary)
            }
        }
        .padding()
    }

    private var medium: some View {
        VStack(alignment: .leading, spacing: 8) {
            header
            if let result {
                lessonTitle(result)
                HStack {
                    Label("Каб. \(result.lesson.room ?? "—")", systemImage: "door.left.hand.open")
                    Spacer()
                    countdown(result)
                }
                .font(.caption)
            } else {
                Text("Ближайших уроков нет").foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
            Text("Обновлено: \(entry.snapshot.updatedAt.formatted(date: .omitted, time: .shortened))")
                .font(.system(size: 9))
                .foregroundStyle(.tertiary)
        }
        .padding()
    }

    private var large: some View {
        VStack(alignment: .leading, spacing: 10) {
            header
            if let result {
                lessonTitle(result)
                countdown(result)
            }
            Divider()
            Text("УРОКИ")
                .font(.caption2.weight(.bold))
                .foregroundStyle(.secondary)
            ForEach(entry.snapshot.lessons.filter { $0.endsAt > entry.date }.prefix(5)) { lesson in
                HStack {
                    Text(String(lesson.lessonNumber))
                        .font(.caption.monospacedDigit())
                        .frame(width: 22)
                    Text(lesson.subject).lineLimit(1)
                    Spacer(minLength: 4)
                    Text(lesson.startsAt.formatted(date: .omitted, time: .shortened))
                        .font(.caption.monospacedDigit())
                        .foregroundStyle(.secondary)
                }
            }
            Spacer(minLength: 0)
        }
        .padding()
    }

    private var header: some View {
        HStack {
            Image(systemName: "graduationcap.fill").foregroundStyle(.indigo)
            Text(entry.snapshot.className).font(.caption.weight(.bold))
            Spacer()
            Text("SCHOOL HUB")
                .font(.system(size: 8, weight: .bold))
                .foregroundStyle(.secondary)
        }
    }

    @ViewBuilder
    private func lessonTitle(_ result: NextLessonResolver.Result) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(result.isCurrent ? "СЕЙЧАС" : "СЛЕДУЮЩИЙ УРОК")
                .font(.system(size: 9, weight: .bold))
                .foregroundStyle(.secondary)
            Text(result.lesson.subject)
                .font(.headline)
                .lineLimit(2)
            Text("Кабинет \(result.lesson.room ?? "—")")
                .font(.caption)
                .foregroundStyle(.secondary)
        }
    }

    private func countdown(_ result: NextLessonResolver.Result) -> some View {
        let target = result.isCurrent ? result.lesson.endsAt : result.lesson.startsAt
        return HStack(spacing: 5) {
            Image(systemName: "timer")
            Text(target, style: .timer).monospacedDigit()
            Text(result.isCurrent ? "до конца" : "до начала")
        }
        .font(.caption.weight(.semibold))
    }
}

struct SchoolHubScheduleWidget: Widget {
    let kind = "SchoolHubScheduleWidget"

    var body: some WidgetConfiguration {
        StaticConfiguration(kind: kind, provider: SchoolHubScheduleProvider()) { entry in
            SchoolHubScheduleWidgetView(entry: entry)
        }
        .configurationDisplayName("School Hub — расписание")
        .description("Следующий урок, кабинет и время до звонка.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }
}

struct SchoolHubLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: SchoolHubActivityAttributes.self) { context in
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text(context.attributes.className).font(.caption.weight(.bold)).foregroundStyle(.secondary)
                    Text(context.state.subject).font(.headline)
                    if let room = context.state.room {
                        Text("Кабинет \(room)").font(.caption).foregroundStyle(.secondary)
                    }
                }
                Spacer()
                VStack(alignment: .trailing, spacing: 4) {
                    Text(context.state.endsAt, style: .timer).font(.title3.monospacedDigit())
                    Text("до звонка").font(.caption2).foregroundStyle(.secondary)
                }
            }
            .padding()
            .activityBackgroundTint(.indigo.opacity(0.16))
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Image(systemName: "graduationcap.fill")
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(context.state.subject).font(.headline)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    Text(context.state.endsAt, style: .timer).monospacedDigit()
                }
                DynamicIslandExpandedRegion(.bottom) {
                    Text("Кабинет \(context.state.room ?? "—") · \(context.attributes.className)")
                        .font(.caption)
                }
            } compactLeading: {
                Image(systemName: "graduationcap.fill")
            } compactTrailing: {
                Text(context.state.endsAt, style: .timer).monospacedDigit()
            } minimal: {
                Image(systemName: "graduationcap.fill")
            }
        }
    }
}

@main
struct SchoolHubWidgetsBundle: WidgetBundle {
    var body: some Widget {
        SchoolHubScheduleWidget()
        SchoolHubLiveActivity()
    }
}
