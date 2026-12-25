import Foundation
import Supabase

struct SchoolProfile: Decodable {
    let user_id: UUID
    let display_name: String?
    let class_name: String?
    let schedule_mode: String?
}

struct SchoolLesson: Decodable, Identifiable {
    let id: String
    let lesson_date: String
    let lesson_number: Int
    let subject: String
    let start_time: String
    let end_time: String
    let room: String?
    let status: String

    enum CodingKeys: String, CodingKey {
        case id, lesson_date, lesson_number, subject, start_time, end_time, room, status
    }

    init(from decoder: Decoder) throws {
        let values = try decoder.container(keyedBy: CodingKeys.self)
        if let stringID = try? values.decode(String.self, forKey: .id) {
            id = stringID
        } else if let numericID = try? values.decode(Int.self, forKey: .id) {
            id = String(numericID)
        } else {
            id = UUID().uuidString
        }
        lesson_date = try values.decode(String.self, forKey: .lesson_date)
        lesson_number = try values.decode(Int.self, forKey: .lesson_number)
        subject = try values.decode(String.self, forKey: .subject)
        start_time = try values.decode(String.self, forKey: .start_time)
        end_time = try values.decode(String.self, forKey: .end_time)
        if let stringRoom = try? values.decode(String.self, forKey: .room) {
            room = stringRoom
        } else if let numericRoom = try? values.decode(Int.self, forKey: .room) {
            room = String(numericRoom)
        } else {
            room = nil
        }
        status = try values.decodeIfPresent(String.self, forKey: .status) ?? "scheduled"
    }

    var widgetLesson: WidgetLesson? {
        guard let start = Self.makeDate(date: lesson_date, time: start_time),
              let end = Self.makeDate(date: lesson_date, time: end_time) else { return nil }
        return WidgetLesson(
            id: id,
            lessonNumber: lesson_number,
            subject: subject,
            room: room,
            startsAt: start,
            endsAt: end,
            status: status
        )
    }

    private static func makeDate(date: String, time: String) -> Date? {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = .current
        formatter.dateFormat = "yyyy-MM-dd HH:mm:ss"
        let normalizedTime = time.count == 5 ? time + ":00" : String(time.prefix(8))
        return formatter.date(from: date + " " + normalizedTime)
    }
}

enum SchoolHubConfigurationError: LocalizedError {
    case missingSupabaseConfiguration

    var errorDescription: String? {
        "Не найдены настройки Supabase. Проверьте SUPABASE_URL и SUPABASE_PUBLISHABLE_KEY в Config/Secrets.xcconfig."
    }
}

final class SupabaseService {
    private let client: SupabaseClient?

    init() {
        let info = Bundle.main.infoDictionary
        let urlString = info?["SUPABASE_URL"] as? String
        let publishableKey = info?["SUPABASE_PUBLISHABLE_KEY"] as? String

        if let urlString, let url = URL(string: urlString),
           let publishableKey, !publishableKey.isEmpty {
            client = SupabaseClient(supabaseURL: url, supabaseKey: publishableKey)
        } else {
            client = nil
        }
    }

    private func configuredClient() throws -> SupabaseClient {
        guard let client else { throw SchoolHubConfigurationError.missingSupabaseConfiguration }
        return client
    }

    func signIn(email: String, password: String) async throws {
        try await configuredClient().auth.signIn(email: email, password: password)
    }

    func signUp(email: String, password: String) async throws {
        try await configuredClient().auth.signUp(email: email, password: password)
    }

    func signOut() async throws {
        try await configuredClient().auth.signOut()
    }

    func currentUserID() async throws -> UUID? {
        let client = try configuredClient()
        do {
            let session = try await client.auth.session
            return session.user.id
        } catch {
            return nil
        }
    }

    func profile(for userID: UUID) async throws -> SchoolProfile? {
        let rows: [SchoolProfile] = try await configuredClient()
            .from("user_profiles")
            .select()
            .eq("user_id", value: userID.uuidString)
            .limit(1)
            .execute()
            .value
        return rows.first
    }

    func lessons(
        profile: SchoolProfile?,
        from: String,
        to: String
    ) async throws -> [SchoolLesson] {
        let client = try configuredClient()
        let usesPersonalSchedule = profile?.schedule_mode == "personal"

        if usesPersonalSchedule {
            let rows: [SchoolLesson] = try await client
                .from("user_schedule_entries")
                .select()
                .gte("lesson_date", value: from)
                .lte("lesson_date", value: to)
                .order("lesson_date", ascending: true)
                .order("lesson_number", ascending: true)
                .execute()
                .value
            return rows
        }

        let className = profile?.class_name?.isEmpty == false ? profile!.class_name! : "10А"
        let rows: [SchoolLesson] = try await client
            .from("schedule_entries")
            .select()
            .eq("class_name", value: className)
            .gte("lesson_date", value: from)
            .lte("lesson_date", value: to)
            .order("lesson_date", ascending: true)
            .order("lesson_number", ascending: true)
            .execute()
            .value
        return rows
    }
}
