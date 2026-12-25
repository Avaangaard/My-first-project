import Foundation
import Observation
import SwiftUI
import WidgetKit

@MainActor
@Observable
final class AppModel {
    private let service = SupabaseService()

    var isAuthenticated = false
    var isLoading = false
    var email = ""
    var password = ""
    var errorMessage: String?
    var displayName = ""
    var className = "10А"
    var lessons: [SchoolLesson] = []
    var preferredColorScheme: ColorScheme? = .dark

    var nextLesson: NextLessonResolver.Result? {
        let widgets = lessons.compactMap(\.widgetLesson)
        return NextLessonResolver.currentOrNext(in: widgets, at: .now)
    }

    func restoreSession() async {
        do {
            guard let userID = try await service.currentUserID() else { return }
            isAuthenticated = true
            await loadProfileAndSchedule(userID: userID)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func signIn(email: String, password: String) async {
        await performAuth {
            try await service.signIn(email: email, password: password)
        }
    }

    func signUp(email: String, password: String) async {
        await performAuth {
            try await service.signUp(email: email, password: password)
        }
    }

    private func performAuth(_ operation: () async throws -> Void) async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        do {
            try await operation()
            guard let userID = try await service.currentUserID() else {
                errorMessage = "Аккаунт создан. Если включено подтверждение почты, проверьте письмо и затем войдите."
                return
            }
            isAuthenticated = true
            await loadProfileAndSchedule(userID: userID)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func refresh() async {
        guard let userID = try? await service.currentUserID() else { return }
        await loadProfileAndSchedule(userID: userID)
    }

    private func loadProfileAndSchedule(userID: UUID) async {
        isLoading = true
        defer { isLoading = false }

        do {
            let profile = try await service.profile(for: userID)
            displayName = profile?.display_name ?? ""
            className = profile?.class_name ?? "10А"

            let calendar = Calendar.current
            let today = calendar.startOfDay(for: .now)
            let weekday = calendar.component(.weekday, from: today)
            let daysFromMonday = (weekday + 5) % 7
            let monday = calendar.date(byAdding: .day, value: -daysFromMonday, to: today) ?? today
            let sunday = calendar.date(byAdding: .day, value: 6, to: monday) ?? today
            let formatter = DateFormatter()
            formatter.locale = Locale(identifier: "en_US_POSIX")
            formatter.dateFormat = "yyyy-MM-dd"

            lessons = try await service.lessons(
                userID: userID,
                profile: profile,
                from: formatter.string(from: monday),
                to: formatter.string(from: sunday)
            )

            let snapshot = WidgetSnapshot(
                className: className,
                updatedAt: .now,
                lessons: lessons.compactMap(\.widgetLesson)
            )
            WidgetSnapshotStore.save(snapshot)
            WidgetCenter.shared.reloadAllTimelines()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    func signOut() async {
        do {
            try await service.signOut()
            isAuthenticated = false
            lessons = []
            displayName = ""
            WidgetSnapshotStore.clear()
            WidgetCenter.shared.reloadAllTimelines()
        } catch {
            errorMessage = error.localizedDescription
        }
    }
}
