import SwiftUI

struct ContentView:View{
 @Environment(AppModel.self) private var model
 @State private var email="";@State private var password="";@State private var signup=false
 var body:some View{
  Group{if model.isAuthenticated{SchoolHubTabs()}else{NavigationStack{VStack(spacing:18){
   Spacer();Image(systemName:"graduationcap.fill").font(.system(size:52)).foregroundStyle(.indigo)
   Text("School Hub").font(.largeTitle.bold());Text("Твоя школьная жизнь — в одном месте").foregroundStyle(.secondary)
   TextField("Электронная почта",text:$email).textContentType(.emailAddress).keyboardType(.emailAddress).textInputAutocapitalization(.never).autocorrectionDisabled().textFieldStyle(.roundedBorder)
   SecureField("Пароль",text:$password).textContentType(signup ? .newPassword:.password).textFieldStyle(.roundedBorder)
   Button(signup ? "Создать аккаунт":"Войти"){Task{if signup{await model.signUp(email:email,password:password)}else{await model.signIn(email:email,password:password)}}}.buttonStyle(.borderedProminent).disabled(model.isLoading || email.isEmpty || password.count<8)
   Button(signup ? "Уже есть аккаунт? Войти":"Создать аккаунт"){signup.toggle()}.font(.footnote)
   if let error=model.errorMessage{Text(error).font(.footnote).foregroundStyle(.red)}
   Spacer()
  }.padding(24).navigationBarHidden(true)}}}
  .task{
   await model.restoreSession()
   while !Task.isCancelled {
    try? await Task.sleep(nanoseconds:30_000_000_000)
    if model.isAuthenticated {
     await model.verifyAccess()
     if model.isPlatformCreator { await model.loadSecurityEvents() }
    }
   }
  }.tint(.indigo)
   .preferredColorScheme(model.preferredColorScheme)
   .alert("Сообщение School Hub",isPresented:Binding(
    get:{model.errorMessage != nil},
    set:{if !$0{model.errorMessage=nil}}
   )){
    Button("Понятно"){model.errorMessage=nil}
   } message:{
    Text(model.errorMessage ?? "Произошла неизвестная ошибка.")
   }
 }
}
struct SchoolHubTabs:View{
 @State private var selectedTab=0
 var body:some View{TabView(selection:$selectedTab){
 ScheduleNativeView().tabItem{Label("Расписание",systemImage:"calendar.day.timeline.left")}.tag(0)
 CalendarNativeView().tabItem{Label("Календарь",systemImage:"calendar")}.tag(1)
 NotesNativeView().tabItem{Label("Заметки",systemImage:"note.text")}.tag(2)
 HomeworkNativeView().tabItem{Label("Задания",systemImage:"book.closed")}.tag(3)
 ChatNativeView().tabItem{Label("Чат",systemImage:"bubble.left.and.bubble.right")}.tag(4)
 MoreNativeView().tabItem{Label("Ещё",systemImage:"square.grid.2x2")}.tag(5)
 }.onOpenURL{url in
  if url.scheme=="schoolhub" && url.host=="schedule"{selectedTab=0}
 }}
}
struct ScheduleNativeView:View{
 @Environment(AppModel.self) private var m
 @State private var weekAnchor=Date()
 private var weekStart:Date{
  let calendar=Calendar.current
  let day=calendar.startOfDay(for:weekAnchor)
  let weekday=calendar.component(.weekday,from:day)
  return calendar.date(byAdding:.day,value:-((weekday+5)%7),to:day) ?? day
 }
 private var weekEnd:Date{Calendar.current.date(byAdding:.day,value:6,to:weekStart) ?? weekStart}
 private var weekLabel:String{
  let formatter=DateFormatter()
  formatter.locale=Locale(identifier:"ru_RU")
  formatter.dateFormat="d MMM"
  return "\(formatter.string(from:weekStart)) — \(formatter.string(from:weekEnd))"
 }
 var body:some View{NavigationStack{List{
  Section{
   HStack{
    Button{weekAnchor=Calendar.current.date(byAdding:.day,value:-7,to:weekAnchor) ?? weekAnchor}label:{Image(systemName:"chevron.left").frame(minWidth:36,minHeight:36)}
    Spacer()
    VStack(spacing:3){Text(weekLabel).font(.headline);Text(Calendar.current.isDate(weekAnchor,equalTo:.now,toGranularity:.weekOfYear) ? "Текущая неделя":"Выбранная неделя").font(.caption).foregroundStyle(.secondary)}
    Spacer()
    Button{weekAnchor=Calendar.current.date(byAdding:.day,value:7,to:weekAnchor) ?? weekAnchor}label:{Image(systemName:"chevron.right").frame(minWidth:36,minHeight:36)}
   }
   Button("К текущей неделе"){weekAnchor=Date()}
    .font(.caption)
    .disabled(Calendar.current.isDate(weekAnchor,equalTo:.now,toGranularity:.weekOfYear))
  }
  if Calendar.current.isDate(weekAnchor,equalTo:.now,toGranularity:.weekOfYear),let n=m.nextLesson{
   Section(n.isCurrent ? "Сейчас идёт":"Следующий урок"){
    VStack(alignment:.leading,spacing:7){
     Text(n.lesson.subject).font(.title2.bold())
     Label("Кабинет: \(n.lesson.room ?? "—")",systemImage:"door.left.hand.open")
     Text(n.isCurrent ? "Заканчивается":"Начинается").font(.caption).foregroundStyle(.secondary)
     Text(n.isCurrent ? n.lesson.endsAt.formatted(date:.omitted,time:.shortened):n.lesson.startsAt.formatted(date:.omitted,time:.shortened)).font(.title3.monospacedDigit().bold())
    }
   }
  }
  Section("Расписание недели"){
   if m.lessons.isEmpty{ContentUnavailableView("На этой неделе уроков нет",systemImage:"calendar.badge.clock",description:Text("Попробуй другую неделю или обнови расписание."))}
   ForEach(m.lessons){l in
    HStack{
     VStack(alignment:.leading,spacing:4){
      Text(l.subject).font(.headline)
      Text("\(l.lesson_date) · кабинет \(l.room ?? "—")").font(.caption).foregroundStyle(.secondary)
     }
     Spacer()
     Text("\(l.start_time.prefix(5))–\(l.end_time.prefix(5))").font(.caption.monospacedDigit())
    }
   }
  }
 }.navigationTitle("Расписание")
  .toolbar{Button{Task{await m.loadSchedule(around:weekAnchor)}}label:{Image(systemName:"arrow.clockwise")}}
  .task{await m.loadSchedule(around:weekAnchor)}
  .onChange(of:weekAnchor){_,newDate in Task{await m.loadSchedule(around:newDate)}}
  .refreshable{await m.loadSchedule(around:weekAnchor)}
 }}
}
struct CalendarNativeView:View{
 @Environment(AppModel.self) private var m
 @State private var date=Date();@State private var title="";@State private var time="";@State private var note="";@State private var adding=false
 private var key:String{Self.df.string(from:date)}
 private static let df:DateFormatter={let f=DateFormatter();f.locale=Locale(identifier:"en_US_POSIX");f.dateFormat="yyyy-MM-dd";return f}()
 var body:some View{NavigationStack{List{
  Section("Дата"){DatePicker("Выбрать дату",selection:$date,displayedComponents:.date);Button("Добавить событие"){adding=true}}
  Section("Личные события"){let rows=m.events.filter{$0.event_date==key};if rows.isEmpty{Text("На эту дату событий нет.").foregroundStyle(.secondary)}
   ForEach(rows){e in VStack(alignment:.leading){Text(e.title).font(.headline);if let t=e.start_time{Text(t).font(.caption)};if let n=e.note{Text(n)}}.swipeActions{Button("Удалить",role:.destructive){Task{await m.deleteEvent(e)}}}}
  }
 }.navigationTitle("Календарь").task{await m.refreshCalendar(around:date)}.onChange(of:date){_,newDate in Task{await m.refreshCalendar(around:newDate)}}.sheet(isPresented:$adding){NavigationStack{Form{TextField("Название",text:$title);TextField("Время",text:$time);TextField("Примечание",text:$note,axis:.vertical)}.navigationTitle("Новое событие").toolbar{
  ToolbarItem(placement:.cancellationAction){Button("Отмена"){adding=false}}
  ToolbarItem(placement:.confirmationAction){Button("Сохранить"){Task{await m.addEvent(date:key,title:title,time:time.isEmpty ? nil:time,note:note.isEmpty ? nil:note);title="";time="";note="";adding=false}}.disabled(title.trimmingCharacters(in:.whitespaces).isEmpty)}
 }}}}}
}
struct NotesNativeView:View{
 @Environment(AppModel.self) private var m
 @State private var title=""
 @State private var bodyText=""
 @State private var editingNote:PersonalSchoolNote?
 var body:some View{NavigationStack{List{
  Section("Новая заметка"){
   TextField("Заголовок",text:$title)
   TextField("Текст",text:$bodyText,axis:.vertical).lineLimit(3...7)
   Button("Сохранить"){
    let t=title.trimmingCharacters(in:.whitespacesAndNewlines)
    let b=bodyText.trimmingCharacters(in:.whitespacesAndNewlines)
    Task{await m.saveNote(title:t,body:b);title="";bodyText=""}
   }.disabled(title.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty || bodyText.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty)
  }
  Section("Мои заметки"){
   if m.notes.isEmpty{Text("Заметок пока нет.").foregroundStyle(.secondary)}
   ForEach(m.notes){n in
    VStack(alignment:.leading,spacing:7){
     Text(n.title).font(.headline)
     Text(n.body).textSelection(.enabled)
     Text(n.updated_at).font(.caption2).foregroundStyle(.secondary)
     Button("Изменить"){
      title=n.title
      bodyText=n.body
      editingNote=n
     }.font(.caption)
    }.swipeActions{
     Button("Удалить",role:.destructive){Task{await m.deleteNote(n)}}
     Button("Изменить"){title=n.title;bodyText=n.body;editingNote=n}.tint(.indigo)
    }
   }
  }
 }.navigationTitle("Заметки")
  .sheet(item:$editingNote){note in
   NavigationStack{
    Form{
     TextField("Заголовок",text:$title)
     TextField("Текст",text:$bodyText,axis:.vertical).lineLimit(5...12)
    }
    .navigationTitle("Изменить заметку")
    .toolbar{
     ToolbarItem(placement:.cancellationAction){Button("Отмена"){editingNote=nil}}
     ToolbarItem(placement:.confirmationAction){
      Button("Сохранить"){
       let t=title.trimmingCharacters(in:.whitespacesAndNewlines)
       let b=bodyText.trimmingCharacters(in:.whitespacesAndNewlines)
       Task{await m.updateNote(note,title:t,body:b);editingNote=nil}
      }.disabled(title.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty || bodyText.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty)
     }
    }
   }
  }
 }}
}
struct HomeworkNativeView:View{
 @Environment(AppModel.self) private var m
 var body:some View{NavigationStack{List{
  if m.groupID == nil{ContentUnavailableView("Нет подключённого класса",systemImage:"person.3")}else if m.homework.isEmpty{ContentUnavailableView("Заданий пока нет",systemImage:"book.closed")}
  ForEach(m.homework){h in VStack(alignment:.leading,spacing:6){Text(h.subject.isEmpty ? "Общее задание":h.subject).font(.caption.bold()).foregroundStyle(.secondary);Text(h.title).font(.headline);if !h.description.isEmpty{Text(h.description)};if let due=h.due_at{Text("Срок: \(due)").font(.caption).foregroundStyle(.secondary)};Button(m.completedHomework.contains(h.id) ? "Отменить выполнение":"Отметить выполненным"){Task{await m.toggleHomework(h)}}.buttonStyle(.bordered)}.padding(.vertical,5)}
 }.navigationTitle("Домашние задания").refreshable{await m.refresh()}}}
}
struct ChatNativeView:View{
 @Environment(AppModel.self) private var m
 @State private var draft=""
 var body:some View{NavigationStack{VStack(spacing:0){
  if m.groupID == nil{ContentUnavailableView("Нет доступа к чату",systemImage:"bubble.left.and.bubble.right",description:Text("Сначала вступи в класс."))}
  else{List(m.messages){msg in VStack(alignment:.leading,spacing:5){Text(m.memberNames[msg.sender_id] ?? "Участник").font(.caption.bold()).foregroundStyle(.secondary);Text(msg.body);Text(msg.created_at).font(.caption2).foregroundStyle(.tertiary)}}
   HStack{TextField("Сообщение классу…",text:$draft,axis:.vertical).textFieldStyle(.roundedBorder);Button{let s=draft.trimmingCharacters(in:.whitespacesAndNewlines);guard !s.isEmpty else{return};Task{await m.sendMessage(s);draft=""}}label:{Image(systemName:"arrow.up.circle.fill").font(.title)}.disabled(draft.trimmingCharacters(in:.whitespaces).isEmpty)}.padding()
  }
 }.navigationTitle("Чат класса").task{while !Task.isCancelled{await m.refreshChat();try? await Task.sleep(for:.seconds(12))}}.toolbar{Button{Task{await m.refreshChat()}}label:{Image(systemName:"arrow.clockwise")}}}}
}
struct MoreNativeView:View{
 @Environment(AppModel.self) private var m
 @State private var joinCode=""
 @State private var newClassName=""
 var body:some View{NavigationStack{List{
  Section("Оформление"){Picker("Тема",selection:Binding(get:{m.preferredColorScheme == .light ? "light":"dark"},set:{m.setAppearance($0)})){Text("Тёмная").tag("dark");Text("Светлая").tag("light")}.pickerStyle(.segmented)}
  Section("Аккаунт"){LabeledContent("Имя",value:m.displayName.isEmpty ? "Не указано":m.displayName);LabeledContent("Класс",value:m.className);LabeledContent("Роль",value:m.memberRole);LabeledContent("Администратор платформы",value:m.isPlatformAdmin ? "Да":"Нет")}
  Section("Мой класс"){
   if m.isPlatformCreator { Label("Создатель платформы · доступ ко всем классам",systemImage:"crown.fill");Text("Права управления платформой закреплены за твоей учётной записью.").font(.footnote).foregroundStyle(.secondary) }
   else if m.groupID != nil { Label("Ты состоишь в одном классе",systemImage:"checkmark.seal.fill");Text("Обычный участник. Управление классом и выдача ролей недоступны.").font(.footnote).foregroundStyle(.secondary) }
   else {
    TextField("Код приглашения",text:$joinCode).textInputAutocapitalization(.characters).autocorrectionDisabled()
    Button("Отправить заявку на вступление"){Task{await m.joinClass(code:joinCode);joinCode=""}}.disabled(joinCode.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty)
    Divider()
    TextField("Название нового класса",text:$newClassName)
    Button("Запросить создание класса"){Task{await m.requestClassCreation(name:newClassName);newClassName=""}}.disabled(newClassName.trimmingCharacters(in:.whitespacesAndNewlines).isEmpty)
    Text("Можно состоять только в одном классе. Создание требует одобрения владельца платформы; создатель заявки не получает прав управления.").font(.footnote).foregroundStyle(.secondary)
   }
   if let message=m.classAccessMessage{Text(message).font(.footnote).foregroundStyle(.secondary)}
  }
  Section("Участники"){ForEach(m.members){x in HStack{Text(m.memberNames[x.user_id] ?? "Участник");Spacer();Text(x.member_role).foregroundStyle(.secondary)}}}
  Section("Уведомления"){ForEach(m.notifications){n in Button{if n.read_at == nil{Task{await m.markRead(n)}}}label:{VStack(alignment:.leading){Text(n.title).font(.headline);Text(n.body).font(.subheadline).foregroundStyle(.secondary);Text(n.created_at).font(.caption2).foregroundStyle(.tertiary)}}.buttonStyle(.plain)}}
  if m.isPlatformAdmin {
   Section("Управление классами") {
    Button("Обновить заявки и классы"){Task{await m.loadAdminData()}}
    ForEach(m.adminClasses){group in
     VStack(alignment:.leading,spacing:7){
      Text(group.class_name).font(.headline)
      Text("Участников: \(group.members.count)").font(.caption).foregroundStyle(.secondary)
      if let code=group.invite_code { Text("Код: \(code)").font(.caption.monospaced()).textSelection(.enabled) }
      Button("Создать новый код приглашения"){Task{await m.rotateInvite(group.id)}}
      ForEach(group.requests){request in
       VStack(alignment:.leading){
        Text("Заявка: \(request.display_name ?? "Участник")").font(.subheadline)
        HStack{
         Button("Одобрить"){Task{await m.reviewJoin(request.id,approve:true)}}
         Button("Отклонить",role:.destructive){Task{await m.reviewJoin(request.id,approve:false)}}
        }.buttonStyle(.bordered)
       }
      }
      ForEach(group.members){member in
       HStack{
        Text(member.display_name)
        Spacer()
        if m.isPlatformCreator && member.user_id != UUID(uuidString:"74aceade-0c98-428a-a4b3-aeadc0dcd7d5") {
         Button("Исключить",role:.destructive){Task{await m.removeMember(groupID:group.id,userID:member.user_id)}}.font(.caption)
        }
       }
      }
     }.padding(.vertical,4)
    }
   }
   if m.isPlatformCreator {
    Section("Заявки на создание классов") {
     if m.adminCreationRequests.isEmpty { Text("Новых заявок нет.").foregroundStyle(.secondary) }
     ForEach(m.adminCreationRequests){request in
      VStack(alignment:.leading,spacing:6){
       Text(request.class_name).font(.headline)
       Text(request.display_name ?? "Пользователь").font(.caption).foregroundStyle(.secondary)
       HStack{
        Button("Одобрить"){Task{await m.reviewCreation(request.id,approve:true)}}
        Button("Отклонить",role:.destructive){Task{await m.reviewCreation(request.id,approve:false)}}
       }.buttonStyle(.bordered)
      }
     }
    }
   }
  }
  if m.isPlatformCreator {
   Section("Роли пользователей") {
    ForEach(m.platformUsers){user in
     VStack(alignment:.leading,spacing:6){
      Text(user.display_name).font(.headline)
      Text([user.email,user.class_membership,user.role].compactMap{$0}.joined(separator:" · ")).font(.caption).foregroundStyle(.secondary)
      if user.role != "creator" {
       HStack{
        Button("Обычный"){Task{await m.setPlatformRole(userID:user.user_id,role:"user")}}
        Button("Модератор"){Task{await m.setPlatformRole(userID:user.user_id,role:"moderator")}}
        Button("Админ"){Task{await m.setPlatformRole(userID:user.user_id,role:"admin")}}
       }.buttonStyle(.bordered).font(.caption)
      } else {
       Text("Создатель платформы · защищённая роль").font(.caption).foregroundStyle(.secondary)
      }
     }.padding(.vertical,3)
    }
   }
  }
  if m.isPlatformCreator {
   Section("Центр безопасности"){
    Button("Обновить сигналы"){Task{await m.loadSecurityEvents()}}
    if m.securityEvents.isEmpty{Text("Подозрительных действий пока не обнаружено.").foregroundStyle(.secondary)}
    ForEach(m.securityEvents){event in
     VStack(alignment:.leading,spacing:6){
      Text(event.event_type.replacingOccurrences(of:"_",with:" ")).font(.headline)
      Text([event.subject_name,event.email,event.severity,event.created_at].compactMap{$0}.joined(separator:" · ")).font(.caption).foregroundStyle(.secondary)
      if let id=event.subject_user_id,id != UUID(uuidString:"74aceade-0c98-428a-a4b3-aeadc0dcd7d5"){
       if event.is_blocked == true && event.blocked_until != nil {
        Button("Снять временное ограничение"){Task{await m.liftSuspension(id)}}
       }else{
        HStack{
         Button("15 мин"){Task{await m.suspendUser(id,minutes:15)}}
         Button("1 час"){Task{await m.suspendUser(id,minutes:60)}}
         Button("24 часа"){Task{await m.suspendUser(id,minutes:1440)}}
        }.buttonStyle(.bordered)
       }
      }
     }.padding(.vertical,4)
    }
   }
  }
  Section{Button("Обновить данные"){Task{await m.refresh()}};Button("Выйти из аккаунта",role:.destructive){Task{await m.signOut()}}}
 }.navigationTitle("Ещё")}}
}
