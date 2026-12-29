import ActivityKit
import Foundation

struct SchoolHubActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        var subject: String
        var room: String?
        var endsAt: Date
        var nextSubject: String?
    }

    var className: String
}
