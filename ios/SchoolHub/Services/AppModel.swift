import ActivityKit
import Foundation
import Observation
import SwiftUI
import WidgetKit

@MainActor @Observable final class AppModel {
 private let service=SupabaseService()
 var isAuthenticated=false;var isLoading=false;var errorMessage:String?
 var displayName="";var className="10А";var lessons:[SchoolLesson]=[]
 var notes:[PersonalSchoolNote]=[];var events:[SchoolCalendarEvent]=[]
 var homework:[HomeworkItem]=[];var completedHomework:Set<Int64>=[]
 var messages:[ChatMessage]=[];var members:[ClassMember]=[];var memberNames:[UUID:String]=[:];var notifications:[ClassNotification]=[]
 var groupID:Int64?;var isPlatformAdmin=false;var isPlatformCreator=false;var memberRole="Участник"
 var securityEvents:[SecurityEvent]=[];var adminClasses:[AdminClassSummary]=[];var adminCreationRequests:[AdminCreationRequest]=[];var platformUsers:[PlatformUserSummary]=[];var classAccessMessage:String?
 var preferredColorScheme:ColorScheme?=UserDefaults.standard.string(forKey:"schoolhub.appearance")=="light" ? .light:.dark
 var nextLesson:NextLessonResolver.Result?{NextLessonResolver.currentOrNext(in:lessons.compactMap(\.widgetLesson),at:.now)}
 func setAppearance(_ value:String){UserDefaults.standard.set(value,forKey:"schoolhub.appearance");preferredColorScheme=value=="light" ? .light:.dark}

 func restoreSession()async{
  do{
   guard let id=try await service.currentUserID() else{return}
   guard try await service.appAccessAllowed() else{try await service.signOut();errorMessage="Доступ к School Hub отключён владельцем платформы.";WidgetSnapshotStore.clear();WidgetCenter.shared.reloadAllTimelines();return}
   isAuthenticated=true;await load(userID:id)
  }catch{errorMessage=error.localizedDescription}
 }
 func signIn(email:String,password:String)async{await auth{try await service.signIn(email:email,password:password)}}
 func signUp(email:String,password:String)async{await auth{try await service.signUp(email:email,password:password)}}
 private func auth(_ action:()async throws->Void)async{
  isLoading=true;errorMessage=nil;defer{isLoading=false}
  do{
   try await action()
   guard let id=try await service.currentUserID() else{errorMessage="Аккаунт создан. Подтверди почту, если это требуется, затем войди.";return}
   guard try await service.appAccessAllowed() else{try await service.signOut();errorMessage="Для аккаунта пока нет доступа к School Hub.";return}
   isAuthenticated=true;await load(userID:id)
  }catch{errorMessage=error.localizedDescription}
 }
 func verifyAccess()async{
  do{guard try await service.appAccessAllowed() else{await signOut();errorMessage="Доступ временно ограничён владельцем платформы.";return}}
  catch{errorMessage=error.localizedDescription}
 }
 func refresh()async{
  guard let id=try? await service.currentUserID() else{return}
  do{guard try await service.appAccessAllowed() else{await signOut();errorMessage="Доступ временно ограничён владельцем платформы.";return}}
  catch{errorMessage=error.localizedDescription;return}
  await load(userID:id)
 }
 func joinClass(code:String)async{
  do{
   let result=try await service.joinClass(code:code.trimmingCharacters(in:.whitespacesAndNewlines).uppercased())
   let messages=["pending":"Заявка отправлена. Дождись одобрения владельца платформы.","already_member":"Ты уже состоишь в этом классе.","already_in_class":"У аккаунта уже есть класс. Второй класс недоступен.","pending_other_class":"У тебя уже есть заявка в другой класс.","pending_creation":"Сначала дождись решения по заявке на создание класса.","invalid_code":"Код приглашения не найден.","temporarily_suspended":"Из-за большого числа неверных кодов доступ временно ограничен на 15 минут."]
   classAccessMessage=messages[result] ?? result
   await refresh()
  }catch{classAccessMessage=error.localizedDescription}
 }
 func requestClassCreation(name:String)async{
  do{
   let result=try await service.requestClassCreation(name:name.trimmingCharacters(in:.whitespacesAndNewlines))
   let messages=["pending":"Заявка отправлена. После одобрения ты станешь обычным участником без прав управления.","already_has_class":"У тебя уже есть класс. Создать второй нельзя.","pending_join":"Сначала дождись решения по заявке на вступление."]
   classAccessMessage=messages[result] ?? result
   await refresh()
  }catch{classAccessMessage=error.localizedDescription}
 }
 func loadAdminData()async{
  guard isPlatformAdmin else{return}
  do{
   adminClasses=try await service.adminClasses()
   if isPlatformCreator{
    adminCreationRequests=try await service.adminCreationRequests()
    platformUsers=try await service.platformUsers()
   }else{
    adminCreationRequests=[]
    platformUsers=[]
   }
  }catch{errorMessage=error.localizedDescription}
 }
 func reviewJoin(_ id:Int64,approve:Bool)async{
  do{let result=try await service.reviewJoinRequest(id:id,approve:approve);classAccessMessage=result=="approved" ? "Заявка одобрена.":"Заявка обработана: \(result)";await loadAdminData()}
  catch{errorMessage=error.localizedDescription}
 }
 func reviewCreation(_ id:Int64,approve:Bool)async{
  guard isPlatformCreator else{return}
  do{let result=try await service.reviewCreationRequest(id:id,approve:approve);classAccessMessage=result=="approved" ? "Класс создан, пользователь добавлен как участник.":"Заявка обработана: \(result)";await loadAdminData()}
  catch{errorMessage=error.localizedDescription}
 }
 func rotateInvite(_ groupID:Int64)async{
  do{let code=try await service.rotateInvite(groupID:groupID);classAccessMessage="Новый код приглашения: \(code)";await loadAdminData()}
  catch{errorMessage=error.localizedDescription}
 }
 func removeMember(groupID:Int64,userID:UUID)async{
  do{try await service.removeClassMember(groupID:groupID,userID:userID);await loadAdminData()}
  catch{errorMessage=error.localizedDescription}
 }
 func setPlatformRole(userID:UUID,role:String)async{
  guard isPlatformCreator else{return}
  do{try await service.setPlatformRole(userID:userID,role:role);await loadAdminData()}
  catch{errorMessage=error.localizedDescription}
 }
 func loadSecurityEvents()async{
  guard isPlatformCreator else{return}
  do{securityEvents=try await service.securityEvents()}catch{errorMessage=error.localizedDescription}
 }
 func suspendUser(_ id:UUID,minutes:Int)async{
  do{try await service.suspendUser(id:id,minutes:minutes);await loadSecurityEvents()}catch{errorMessage=error.localizedDescription}
 }
 func liftSuspension(_ id:UUID)async{
  do{try await service.liftSuspension(id:id);await loadSecurityEvents()}catch{errorMessage=error.localizedDescription}
 }
 private func load(userID:UUID)async{
  isLoading=true;defer{isLoading=false}
  do{
   let profile=try await service.profile(for:userID)
   displayName=profile?.display_name ?? "";className=profile?.class_name ?? "10А"
   isPlatformAdmin=(try? await service.isPlatformAdmin()) ?? false
   isPlatformCreator=(userID==UUID(uuidString:"74aceade-0c98-428a-a4b3-aeadc0dcd7d5"))
   if isPlatformAdmin { await loadAdminData() }
   if isPlatformCreator { await loadSecurityEvents() }
   let membership=try await service.membership(userID:userID)
   groupID=membership?.group_id;memberRole=membership?.member_role ?? (isPlatformAdmin ? "Администратор":"Нет класса")
   await loadSchedule(around:.now, profile:profile)
   notes=(try? await service.notes(userID:userID)) ?? []
   let monthStart=cal.dateInterval(of:.month,for:today)?.start ?? monday
   let monthEnd=cal.dateInterval(of:.month,for:today)?.end ?? sunday
   events=(try? await service.calendarEvents(from:f.string(from:monthStart),to:f.string(from:monthEnd.addingTimeInterval(-1)))) ?? []
   notifications=(try? await service.notifications(userID:userID)) ?? []
   if let groupID{
    homework=(try? await service.homework(groupID:groupID)) ?? []
    completedHomework=(try? await service.completedHomework(userID:userID,ids:homework.map(\.id))) ?? []
    messages=(try? await service.messages(groupID:groupID)) ?? []
    members=(try? await service.members(groupID:groupID)) ?? []
    let profiles=(try? await service.profiles(userIDs:members.map(\.user_id))) ?? []
    memberNames=Dictionary(uniqueKeysWithValues:profiles.compactMap{p in p.display_name.map{(p.user_id,$0)}})
   }else{homework=[];completedHomework=[];messages=[];members=[];memberNames=[:]}
   WidgetSnapshotStore.save(WidgetSnapshot(className:className,updatedAt:.now,lessons:lessons.compactMap(\.widgetLesson)))
   WidgetCenter.shared.reloadAllTimelines()
   await syncLiveActivity()
  }catch{errorMessage=error.localizedDescription}
 }
 func loadSchedule(around date:Date)async{
  guard let id=try? await service.currentUserID() else{return}
  do{
   let profile=try await service.profile(for:id)
   await loadSchedule(around:date,profile:profile)
  }catch{errorMessage=error.localizedDescription}
 }
 private func loadSchedule(around date:Date,profile:SchoolProfile?)async{
  let calendar=Calendar.current
  let day=calendar.startOfDay(for:date)
  let weekday=calendar.component(.weekday,from:day)
  let monday=calendar.date(byAdding:.day,value:-((weekday+5)%7),to:day) ?? day
  let sunday=calendar.date(byAdding:.day,value:6,to:monday) ?? day
  let formatter=DateFormatter()
  formatter.locale=Locale(identifier:"en_US_POSIX")
  formatter.dateFormat="yyyy-MM-dd"
  do{
   lessons=try await service.lessons(profile:profile,from:formatter.string(from:monday),to:formatter.string(from:sunday))
   WidgetSnapshotStore.save(WidgetSnapshot(className:className,updatedAt:.now,lessons:lessons.compactMap(\.widgetLesson)))
   WidgetCenter.shared.reloadAllTimelines()
   await syncLiveActivity()
  }catch{errorMessage=error.localizedDescription}
 }
 private func syncLiveActivity() async {
  guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
  let active = Activity<SchoolHubActivityAttributes>.activities
  guard let current = nextLesson, current.isCurrent else {
   for activity in active { await activity.end(nil, dismissalPolicy: .immediate) }
   return
  }
  let upcoming = lessons.compactMap(\.widgetLesson).filter { $0.startsAt >= current.lesson.endsAt }.sorted { $0.startsAt < $1.startsAt }.first
  let state = SchoolHubActivityAttributes.ContentState(subject: current.lesson.subject, room: current.lesson.room, endsAt: current.lesson.endsAt, nextSubject: upcoming?.subject)
  let content = ActivityContent(state: state, staleDate: current.lesson.endsAt)
  if let activity = active.first { await activity.update(content) }
  else { _ = try? Activity.request(attributes: SchoolHubActivityAttributes(className: className), content: content, pushType: nil) }
 }
 func saveNote(title:String,body:String)async{guard let id=try? await service.currentUserID() else{return};do{try await service.saveNote(userID:id,title:title,body:body);notes=try await service.notes(userID:id)}catch{errorMessage=error.localizedDescription}}
 func updateNote(_ note:PersonalSchoolNote,title:String,body:String)async{
  guard let id=try? await service.currentUserID() else{return}
  do{try await service.updateNote(id:note.id,userID:id,title:title,body:body);notes=try await service.notes(userID:id)}
  catch{errorMessage=error.localizedDescription}
 }
 func deleteNote(_ n:PersonalSchoolNote)async{do{try await service.deleteNote(id:n.id);notes.removeAll{$0.id==n.id}}catch{errorMessage=error.localizedDescription}}
 func addEvent(date:String,title:String,time:String?,note:String?)async{do{try await service.addCalendarEvent(date:date,title:title,time:time,note:note);await refresh()}catch{errorMessage=error.localizedDescription}}
 func deleteEvent(_ e:SchoolCalendarEvent)async{do{try await service.deleteCalendarEvent(id:e.id.rawValue);events.removeAll{$0.id==e.id}}catch{errorMessage=error.localizedDescription}}
 func toggleHomework(_ h:HomeworkItem)async{guard let id=try? await service.currentUserID() else{return};let done = !completedHomework.contains(h.id);do{try await service.setHomeworkCompleted(id:h.id,userID:id,completed:done);if done{completedHomework.insert(h.id)}else{completedHomework.remove(h.id)}}catch{errorMessage=error.localizedDescription}}
 func refreshChat()async{guard let groupID else{return};do{messages=try await service.messages(groupID:groupID);let ids=Array(Set(messages.map(\.sender_id)));let profiles=try await service.profiles(userIDs:ids);memberNames=Dictionary(uniqueKeysWithValues:profiles.compactMap{p in p.display_name.map{(p.user_id,$0)}})}catch{errorMessage=error.localizedDescription}}
 func refreshCalendar(around date:Date)async{let cal=Calendar.current;guard let interval=cal.dateInterval(of:.month,for:date)else{return};let f=DateFormatter();f.locale=Locale(identifier:"en_US_POSIX");f.dateFormat="yyyy-MM-dd";do{events=try await service.calendarEvents(from:f.string(from:interval.start),to:f.string(from:interval.end.addingTimeInterval(-1)))}catch{errorMessage=error.localizedDescription}}
 func sendMessage(_ text:String)async{guard let groupID,let id=try? await service.currentUserID() else{return};do{try await service.sendMessage(groupID:groupID,userID:id,body:text);await refreshChat()}catch{errorMessage=error.localizedDescription}}
 func markRead(_ n:ClassNotification)async{do{try await service.markNotificationRead(id:n.id.rawValue);if let i=notifications.firstIndex(where:{$0.id==n.id}){notifications[i]=ClassNotification(id:n.id,title:n.title,body:n.body,notification_type:n.notification_type,created_at:n.created_at,read_at:ISO8601DateFormatter().string(from:.now))}}catch{errorMessage=error.localizedDescription}}
 func signOut()async{do{try await service.signOut();for activity in Activity<SchoolHubActivityAttributes>.activities { await activity.end(nil,dismissalPolicy:.immediate) };isAuthenticated=false;lessons=[];notes=[];events=[];homework=[];completedHomework=[];messages=[];members=[];memberNames=[:];notifications=[];securityEvents=[];adminClasses=[];adminCreationRequests=[];platformUsers=[];groupID=nil;displayName="";isPlatformCreator=false;WidgetSnapshotStore.clear();WidgetCenter.shared.reloadAllTimelines()}catch{errorMessage=error.localizedDescription}}
}
