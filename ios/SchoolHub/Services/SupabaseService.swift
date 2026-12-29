import Foundation
import Supabase

struct SchoolProfile: Decodable { let user_id:UUID; let display_name:String?; let class_name:String?; let schedule_mode:String? }
private struct JoinClassRPC:Encodable{let p_code:String}
private struct CreateClassRPC:Encodable{let p_class_name:String}
private struct SecurityEventsRPC:Encodable{let p_limit:Int}
private struct SuspendUserRPC:Encodable{let p_user_id:UUID;let p_minutes:Int;let p_reason:String}
private struct LiftSuspensionRPC:Encodable{let p_user_id:UUID}
private struct ReviewRequestRPC:Encodable{let p_request_id:Int64;let p_approve:Bool}
private struct GroupRPC:Encodable{let p_group_id:Int64}
private struct RemoveMemberRPC:Encodable{let p_group_id:Int64;let p_user_id:UUID}
private struct SetRoleRPC:Encodable{let p_user_id:UUID;let p_role:String}
struct SchoolLesson: Decodable, Identifiable {
 let id:String; let lesson_date:String; let lesson_number:Int; let subject:String; let start_time:String; let end_time:String; let room:String?; let status:String
 enum CodingKeys:String,CodingKey{case id,lesson_date,lesson_number,subject,start_time,end_time,room,status}
 init(from decoder:Decoder)throws{
  let v=try decoder.container(keyedBy:CodingKeys.self)
  if let s=try? v.decode(String.self,forKey:.id){id=s}else if let n=try? v.decode(Int64.self,forKey:.id){id=String(n)}else{id=UUID().uuidString}
  lesson_date=try v.decode(String.self,forKey:.lesson_date);lesson_number=try v.decode(Int.self,forKey:.lesson_number)
  subject=try v.decode(String.self,forKey:.subject);start_time=try v.decode(String.self,forKey:.start_time);end_time=try v.decode(String.self,forKey:.end_time)
  if let s=try? v.decode(String.self,forKey:.room){room=s}else if let n=try? v.decode(Int.self,forKey:.room){room=String(n)}else{room=nil}
  status=try v.decodeIfPresent(String.self,forKey:.status) ?? "scheduled"
 }
 var widgetLesson:WidgetLesson?{
  guard let start=Self.makeDate(lesson_date,start_time),let end=Self.makeDate(lesson_date,end_time) else{return nil}
  return WidgetLesson(id:id,lessonNumber:lesson_number,subject:subject,room:room,startsAt:start,endsAt:end,status:status)
 }
 private static func makeDate(_ day:String,_ time:String)->Date?{
  let f=DateFormatter();f.locale=Locale(identifier:"en_US_POSIX");f.timeZone = .current;f.dateFormat="yyyy-MM-dd HH:mm:ss"
  return f.date(from:day+" "+(time.count==5 ? time+":00":String(time.prefix(8))))
 }
}
enum SchoolHubConfigurationError:LocalizedError{case missing;var errorDescription:String?{"Не найдены настройки Supabase. Проверьте Config/Secrets.xcconfig."}}
final class SupabaseService{
 private let client:SupabaseClient?
 init(){
  let info=Bundle.main.infoDictionary
  if let raw=info?["SUPABASE_URL"] as? String,let url=URL(string:raw),let key=info?["SUPABASE_PUBLISHABLE_KEY"] as? String,!key.isEmpty{client=SupabaseClient(supabaseURL:url,supabaseKey:key)}else{client=nil}
 }
 private func db()throws->SupabaseClient{guard let client else{throw SchoolHubConfigurationError.missing};return client}
 func signIn(email:String,password:String)async throws{try await db().auth.signIn(email:email,password:password)}
 func signUp(email:String,password:String)async throws{try await db().auth.signUp(email:email,password:password)}
 func signOut()async throws{try await db().auth.signOut()}
 func currentUserID()async throws->UUID?{do{return try await db().auth.session.user.id}catch{return nil}}
 func appAccessAllowed()async throws->Bool{try await db().rpc("check_my_app_access").execute().value}
 func isPlatformAdmin()async throws->Bool{try await db().rpc("is_app_admin").execute().value}
 func joinClass(code:String)async throws->String{
  try await db().rpc("request_to_join_class",params:JoinClassRPC(p_code:code)).execute().value
 }
 func requestClassCreation(name:String)async throws->String{
  try await db().rpc("request_class_creation",params:CreateClassRPC(p_class_name:name)).execute().value
 }
 func adminClasses()async throws->[AdminClassSummary]{try await db().rpc("admin_list_classes").execute().value}
 func adminCreationRequests()async throws->[AdminCreationRequest]{try await db().rpc("admin_list_class_creation_requests").execute().value}
 func platformUsers()async throws->[PlatformUserSummary]{try await db().rpc("admin_list_platform_users").execute().value}
 func reviewJoinRequest(id:Int64,approve:Bool)async throws->String{try await db().rpc("review_class_join_request",params:ReviewRequestRPC(p_request_id:id,p_approve:approve)).execute().value}
 func reviewCreationRequest(id:Int64,approve:Bool)async throws->String{try await db().rpc("review_class_creation_request",params:ReviewRequestRPC(p_request_id:id,p_approve:approve)).execute().value}
 func rotateInvite(groupID:Int64)async throws->String{try await db().rpc("rotate_my_class_join_code",params:GroupRPC(p_group_id:groupID)).execute().value}
 func removeClassMember(groupID:Int64,userID:UUID)async throws{try await db().rpc("admin_remove_class_member",params:RemoveMemberRPC(p_group_id:groupID,p_user_id:userID)).execute()}
 func setPlatformRole(userID:UUID,role:String)async throws{try await db().rpc("admin_set_platform_role",params:SetRoleRPC(p_user_id:userID,p_role:role)).execute()}
 func securityEvents()async throws->[SecurityEvent]{
  try await db().rpc("admin_list_security_events",params:SecurityEventsRPC(p_limit:80)).execute().value
 }
 func suspendUser(id:UUID,minutes:Int)async throws{
  try await db().rpc("admin_suspend_user",params:SuspendUserRPC(p_user_id:id,p_minutes:minutes,p_reason:"Решение владельца по сигналу безопасности")).execute()
 }
 func liftSuspension(id:UUID)async throws{
  try await db().rpc("admin_lift_user_suspension",params:LiftSuspensionRPC(p_user_id:id)).execute()
 }
 func profile(for id:UUID)async throws->SchoolProfile?{
  let rows:[SchoolProfile]=try await db().from("user_profiles").select().eq("user_id",value:id.uuidString).limit(1).execute().value
  return rows.first
 }
 func membership(userID:UUID)async throws->ClassMember?{
  let rows:[ClassMember]=try await db().from("class_members").select("user_id,group_id,member_role,joined_at").eq("user_id",value:userID.uuidString).limit(1).execute().value
  return rows.first
 }
 func lessons(profile:SchoolProfile?,from:String,to:String)async throws->[SchoolLesson]{
  let c=try db()
  if profile?.schedule_mode=="personal"{
   let rows:[SchoolLesson]=try await c.from("user_schedule_entries").select().gte("lesson_date",value:from).lte("lesson_date",value:to).order("lesson_date",ascending:true).order("lesson_number",ascending:true).execute().value
   return rows
  }
  let name=profile?.class_name?.isEmpty==false ? profile!.class_name!:"10А"
  let rows:[SchoolLesson]=try await c.from("schedule_entries").select().eq("class_name",value:name).gte("lesson_date",value:from).lte("lesson_date",value:to).order("lesson_date",ascending:true).order("lesson_number",ascending:true).execute().value
  return rows
 }
 func notes(userID:UUID)async throws->[PersonalSchoolNote]{
  try await db().from("personal_notes").select().eq("user_id",value:userID.uuidString).order("updated_at",ascending:false).limit(500).execute().value
 }
 func saveNote(userID:UUID,title:String,body:String)async throws{
  struct P:Encodable{let user_id:UUID;let title:String;let body:String}
  try await db().from("personal_notes").insert(P(user_id:userID,title:title,body:body)).execute()
 }
 func updateNote(id:UUID,userID:UUID,title:String,body:String)async throws{
  struct P:Encodable{let title:String;let body:String;let updated_at:String}
  let stamp=ISO8601DateFormatter().string(from:.now)
  try await db().from("personal_notes").update(P(title:title,body:body,updated_at:stamp)).eq("id",value:id.uuidString).eq("user_id",value:userID.uuidString).execute()
 }
 func deleteNote(id:UUID)async throws{try await db().from("personal_notes").delete().eq("id",value:id.uuidString).execute()}
 func calendarEvents(from:String,to:String)async throws->[SchoolCalendarEvent]{
  try await db().from("user_calendar_events").select().gte("event_date",value:from).lte("event_date",value:to).order("event_date",ascending:true).execute().value
 }
 func addCalendarEvent(date:String,title:String,time:String?,note:String?)async throws{
  try await db().from("user_calendar_events").insert(CalendarEventInsert(event_date:date,title:title,start_time:time,note:note)).execute()
 }
 func deleteCalendarEvent(id:String)async throws{try await db().from("user_calendar_events").delete().eq("id",value:id).execute()}
 func homework(groupID:Int64)async throws->[HomeworkItem]{
  try await db().from("class_homework").select().eq("group_id",value:String(groupID)).order("created_at",ascending:false).limit(100).execute().value
 }
 func completedHomework(userID:UUID,ids:[Int64])async throws->Set<Int64>{
  guard !ids.isEmpty else{return []}
  let rows:[HomeworkCompletionRow]=try await db().from("class_homework_completions").select("homework_id").eq("user_id",value:userID.uuidString).in("homework_id",values:ids.map(String.init)).execute().value
  return Set(rows.map(\.homework_id))
 }
 func setHomeworkCompleted(id:Int64,userID:UUID,completed:Bool)async throws{
  if completed{try await db().from("class_homework_completions").insert(HomeworkCompletionInsert(homework_id:id,user_id:userID)).execute()}
  else{try await db().from("class_homework_completions").delete().eq("homework_id",value:String(id)).eq("user_id",value:userID.uuidString).execute()}
 }
 func messages(groupID:Int64)async throws->[ChatMessage]{
  try await db().from("class_messages").select().eq("group_id",value:String(groupID)).order("created_at",ascending:true).limit(150).execute().value
 }
 func sendMessage(groupID:Int64,userID:UUID,body:String)async throws{
  try await db().from("class_messages").insert(ChatMessageInsert(group_id:groupID,sender_id:userID,body:body,reply_to_id:nil)).execute()
 }
 func members(groupID:Int64)async throws->[ClassMember]{
  try await db().from("class_members").select("user_id,group_id,member_role,joined_at").eq("group_id",value:String(groupID)).order("joined_at",ascending:true).execute().value
 }
 func profiles(userIDs:[UUID])async throws->[ClassmateProfile]{
  guard !userIDs.isEmpty else{return []}
  return try await db().from("user_profiles").select("user_id,display_name").in("user_id",values:userIDs.map(\.uuidString)).execute().value
 }
 func notifications(userID:UUID)async throws->[ClassNotification]{
  try await db().from("class_notifications").select().eq("user_id",value:userID.uuidString).order("created_at",ascending:false).limit(80).execute().value
 }
 func markNotificationRead(id:String)async throws{
  try await db().from("class_notifications").update(["read_at":ISO8601DateFormatter().string(from:.now)]).eq("id",value:id).execute()
 }
}
