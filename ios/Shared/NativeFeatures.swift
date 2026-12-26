import Foundation
struct FlexibleDatabaseID: Decodable, Hashable {
 let rawValue: String
 init(from decoder: Decoder) throws {
  let c=try decoder.singleValueContainer()
  if let s=try? c.decode(String.self){rawValue=s}
  else if let n=try? c.decode(Int64.self){rawValue=String(n)}
  else{throw DecodingError.typeMismatch(String.self,.init(codingPath:decoder.codingPath,debugDescription:"Expected string or integer ID"))}
 }
}
struct SchoolCalendarEvent: Decodable, Identifiable { let id: FlexibleDatabaseID; let event_date:String; let title:String; let start_time:String?; let note:String? }
struct PersonalSchoolNote: Codable, Identifiable { let id:UUID; let user_id:UUID; var title:String; var body:String; let created_at:String; var updated_at:String }
struct HomeworkItem: Decodable, Identifiable { let id:Int64; let group_id:Int64; let created_by:UUID; let subject:String; let title:String; let description:String; let due_at:String?; let created_at:String }
struct ChatMessage: Decodable, Identifiable { let id:Int64; let group_id:Int64; let sender_id:UUID; let body:String; let created_at:String; let reply_to_id:Int64? }
struct ClassMember: Decodable, Identifiable { var id:UUID{user_id}; let user_id:UUID; let group_id:Int64; let member_role:String; let joined_at:String? }
struct ClassmateProfile: Decodable { let user_id:UUID; let display_name:String? }
struct AdminClassMember: Decodable, Identifiable { var id:UUID{user_id};let user_id:UUID;let display_name:String }
struct AdminJoinRequest: Decodable, Identifiable { let id:Int64;let user_id:UUID;let display_name:String?;let created_at:String? }
struct AdminClassSummary: Decodable, Identifiable { let id:Int64;let class_name:String;let invite_code:String?;let members:[AdminClassMember];let requests:[AdminJoinRequest] }
struct AdminCreationRequest: Decodable, Identifiable { let id:Int64;let user_id:UUID;let display_name:String?;let class_name:String;let created_at:String? }
struct PlatformUserSummary: Decodable, Identifiable { var id:UUID{user_id};let user_id:UUID;let email:String?;let display_name:String;let class_name:String?;let class_membership:String?;let created_at:String?;let last_sign_in_at:String?;let email_confirmed:Bool?;let is_blocked:Bool?;let blocked_until:String?;let blocked_reason:String?;let role:String }
struct HomeworkCompletionRow: Decodable { let homework_id:Int64 }
struct ClassNotification: Decodable, Identifiable { let id:FlexibleDatabaseID; let title:String; let body:String; let notification_type:String; let created_at:String; let read_at:String? }
struct CalendarEventInsert: Encodable { let event_date:String; let title:String; let start_time:String?; let note:String? }
struct HomeworkCompletionInsert: Encodable { let homework_id:Int64; let user_id:UUID }
struct ChatMessageInsert: Encodable { let group_id:Int64; let sender_id:UUID; let body:String; let reply_to_id:Int64? }

struct SecurityEvent: Decodable, Identifiable {
 let id:Int64
 let subject_user_id:UUID?
 let event_type:String
 let severity:String
 let created_at:String
 let subject_name:String?
 let email:String?
 let blocked_until:String?
 let is_blocked:Bool?
}
