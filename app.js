const SUPABASE_URL = "https://zmrmzmvhtrcwfoltuwgm.supabase.co";
const SUPABASE_KEY = "sb_publishable_kSjJozDOPvIo6O3t73yIvQ_uLz_wgOv";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:window.localStorage}});
window.schoolSupabaseClient = db;
const bellTimes=[["08:00","08:35"],["08:50","09:25"],["09:40","10:15"],["10:30","11:05"],["11:15","11:50"],["11:55","12:30"],["12:40","13:15"]];
const dayNames=["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];
const dayFull=["Воскресенье","Понедельник","Вторник","Среда","Четверг","Пятница","Суббота"];
const monthNames=["Январь","Февраль","Март","Апрель","Май","Июнь","Июль","Август","Сентябрь","Октябрь","Ноябрь","Декабрь"];
const memorialDates={
 "01-25":"День российского студенчества",
 "02-15":"День памяти о россиянах, исполнявших служебный долг за пределами Отечества",
 "04-09":"День героического штурма и взятия Кёнигсберга",
 "04-12":"День космонавтики",
 "04-19":"День памяти жертв геноцида советского народа; День принятия Крыма, Тамани и Кубани в состав Российской империи",
 "04-26":"День памяти жертв радиационных аварий и катастроф",
 "04-27":"День российского парламентаризма",
 "06-22":"День памяти и скорби",
 "06-29":"День партизан и подпольщиков",
 "07-28":"День Крещения Руси",
 "08-01":"День памяти российских воинов, погибших в Первой мировой войне",
 "09-03":"День солидарности в борьбе с терроризмом",
 "09-30":"День воссоединения ДНР, ЛНР, Запорожской и Херсонской областей с Россией",
 "11-07":"День Октябрьской революции 1917 года",
 "11-21":"День Военной присяги",
 "12-03":"День Неизвестного Солдата",
 "12-09":"День Героев Отечества",
 "12-12":"День Конституции России"
};
const fixedHolidays={
 "01-01":"Новый год",
 "01-02":"Новогодние каникулы",
 "01-03":"Новогодние каникулы",
 "01-04":"Новогодние каникулы",
 "01-05":"Новогодние каникулы",
 "01-06":"Новогодние каникулы",
 "01-07":"Рождество Христово",
 "01-08":"Новогодние каникулы",
 "02-23":"День защитника Отечества",
 "03-08":"Международный женский день",
 "05-01":"Праздник Весны и Труда",
 "05-09":"День Победы",
 "06-12":"День России",
 "11-04":"День народного единства"
};
const transferDays2027={
 "02-22":"Перенос выходного дня",
 "05-03":"Выходной день (перенос)",
 "05-10":"Выходной день (перенос)",
 "06-14":"Выходной день (перенос)",
 "11-05":"Выходной день (перенос)",
 "12-31":"Выходной день (перенос)"
};
const schoolBreaks=[
 {start:"2026-10-26",end:"2026-11-03",title:"Осенние школьные каникулы"},
 {start:"2026-12-31",end:"2027-01-10",title:"Зимние школьные каникулы"},
 {start:"2027-03-27",end:"2027-04-04",title:"Весенние школьные каникулы"},
 {start:"2027-05-27",end:"2027-08-31",title:"Летние школьные каникулы"}
];
let platformUsersCache=[];
let selected=new Date();selected.setHours(0,0,0,0);
let monthCursor=new Date(selected.getFullYear(),selected.getMonth(),1);
let entries=[],cloudEvents=[],personalEvents=[],currentUser=null,userProfile=null,editingLessonId=null;
let localEvents=readStore("schoolCalendarEvents",[]);
let notes=readStore("schoolCalendarNotes",[]);
let reminderTimers=[];
let classRequestsChannel=null;
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
function readStore(key,fallback){try{return JSON.parse(localStorage.getItem(key))||fallback;}catch{return fallback;}}
function saveStore(key,value){try{localStorage.setItem(key,JSON.stringify(value));}catch(error){console.warn("Не удалось сохранить локальные данные",error);}}
function scopedKey(key){return currentUser?key+"_"+currentUser.id:key;}
function cacheScope(){return currentUser?"user_"+currentUser.id:"class_10A_guest";}
function mergeCacheRows(existing,incoming,keyFn){const map=new Map((existing||[]).map(x=>[keyFn(x),x]));(incoming||[]).forEach(x=>map.set(keyFn(x),x));return [...map.values()];}
function updateOfflineUi(){const online=navigator.onLine;const state=document.querySelector("#cloudState");if(state&&!online)state.textContent="Офлайн · сохранённые данные";const addEvent=document.querySelector("#addEventOpen");if(addEvent){addEvent.disabled=!online;addEvent.title=online?"Добавить событие":"Добавление доступно при подключении к интернету";}const addLesson=document.querySelector("#addLessonOpen");if(addLesson){addLesson.disabled=!online;addLesson.title=online?"Добавить урок":"Редактирование доступно при подключении к интернету";}const eventSubmit=document.querySelector("#eventForm button[type=submit]");if(eventSubmit)eventSubmit.disabled=!online;const lessonSubmit=document.querySelector("#lessonForm button[type=submit]");if(lessonSubmit)lessonSubmit.disabled=!online;}

function applyAppearance(settings={}){
 const s={accent:settings.accent||"violet",textSize:settings.textSize||"normal",compact:!!settings.compact,corners:settings.corners||"round",background:settings.background||"glow",navStyle:settings.navStyle||"pill",showClock:settings.showClock!==false,showNextLesson:settings.showNextLesson!==false,reduceMotion:!!settings.reduceMotion};
 document.body.dataset.accent=s.accent;document.body.dataset.textSize=s.textSize;document.body.dataset.corners=s.corners;document.body.dataset.background=s.background;document.body.dataset.navStyle=s.navStyle;
 document.body.classList.toggle("compact-ui",s.compact);document.body.classList.toggle("reduce-motion",s.reduceMotion);
 const clock=document.querySelector(".clock-card"),next=document.querySelector("#nextLessonCard");
 if(clock)clock.hidden=!s.showClock;if(next)next.hidden=!s.showNextLesson;
}
function readAppearance(){return readStore(scopedKey("calendarAppearance"),{});}
function saveAppearance(){
 const s={accent:document.querySelector("#settingsAccent").value,textSize:document.querySelector("#settingsTextSize").value,compact:document.querySelector("#settingsCompact").checked,corners:document.querySelector("#settingsCorners").value,background:document.querySelector("#settingsBackground").value,navStyle:document.querySelector("#settingsNavStyle").value,showClock:document.querySelector("#settingsShowClock").checked,showNextLesson:document.querySelector("#settingsShowNextLesson").checked,reduceMotion:document.querySelector("#settingsReduceMotion").checked};
 saveStore(scopedKey("calendarAppearance"),s);saveStore(scopedKey("calendarStartTab"),document.querySelector("#settingsStartTab").value);applyAppearance(s);
}
function applyTheme(theme){
 const selectedTheme=theme==="light"?"light":"dark";
 document.body.dataset.theme=selectedTheme;
 const button=document.querySelector("#themeToggle");
 if(button){button.textContent=selectedTheme==="dark"?"☀ Светлая тема":"☾ Тёмная тема";button.setAttribute("aria-label",selectedTheme==="dark"?"Включить светлую тему":"Включить тёмную тему");}
 saveStore(scopedKey("calendarTheme"),selectedTheme);
}
document.querySelector("#themeToggle").onclick=()=>applyTheme(document.body.dataset.theme==="dark"?"light":"dark");
applyTheme(readStore(scopedKey("calendarTheme"),"dark"));applyAppearance(readAppearance());

function restoreOwnerInvite(){
 if(!currentUser)return;
 const saved=readStore("calendarOwnerInvite_"+currentUser.id,null);
 const code=saved?.code,link=saved?.link;
 if(code&&link){
  document.querySelector("#ownerJoinCode").textContent=code;
  document.querySelector("#ownerInviteLink").value=link;
  document.querySelector("#ownerInviteRow").hidden=false;
  document.querySelector("#generateJoinCode").textContent="Сменить код";
  document.querySelector("#ownerClassMessage").textContent="Текущий код и ссылка сохранены на этом устройстве.";
 }else{
  document.querySelector("#ownerJoinCode").textContent="Код ещё не сохранён";
  document.querySelector("#ownerInviteRow").hidden=true;
  document.querySelector("#generateJoinCode").textContent="Создать код";
 }
}
function tick(){const d=new Date();document.querySelector("#clock").textContent=d.toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"});document.querySelector("#today").textContent=d.toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long"});renderNextLesson();}
function activateTab(name){
 if(!["home","calendar","schedule","notes"].includes(name))setExtraTabsExpanded(false);
 const all=["home","calendar","schedule","notes","homework","chat","members","notifications","holidays","history","management","profile","interfaceSettings","optimization","controlCenter","school2"];
 document.querySelectorAll(".tab-btn").forEach(b=>b.classList.toggle("active",b.dataset.tab===name));
 all.forEach(t=>{const view=document.querySelector("#"+t+"View");if(view)view.hidden=t!==name;});
 if(name==="home"){window.renderDashboard?.();window.loadClassHomework?.();}
 if(name==="school2"){window.initSchoolHub20?.();}
 if(name==="calendar"){renderCalendar();renderSelectedEvents();}
 if(name==="notes")renderNotes();
 if(name==="homework")window.loadClassHomework?.();
 if(name==="chat")loadClassChat();
 if(name==="members")loadClassMembers();
 if(name==="notifications")loadClassNotifications();
 if(name==="calendar"||name==="holidays")renderHolidays();
 if(name==="history")loadHistoryExtra();
 if(name==="profile")renderProfileSummary();
 if(name==="interfaceSettings")populateInterfaceSettings();
 if(name==="controlCenter"){loadControlCenter();}
 if(name==="management"){const p=document.querySelector("#classAccessPanel");if(p)p.hidden=false;}
}
document.querySelectorAll(".tab-btn").forEach(b=>b.addEventListener("click",()=>activateTab(b.dataset.tab)));
const extraTabsToggle=document.querySelector("#extraTabsToggle");
const extraTabsPanel=document.querySelector("#extraTabsPanel");
const extraTabsEmpty=document.querySelector("#extraTabsEmpty");
function setExtraTabsExpanded(expanded){extraTabsPanel.hidden=!expanded;extraTabsToggle.setAttribute("aria-expanded",String(expanded));document.querySelector("#extraTabsChevron").textContent=expanded?"⌃":"⌄";extraTabsToggle.classList.toggle("is-open",expanded);localStorage.setItem(scopedKey("extraTabsExpanded"),expanded?"1":"0");}
extraTabsToggle.addEventListener("click",()=>setExtraTabsExpanded(extraTabsPanel.hidden));
setExtraTabsExpanded(localStorage.getItem(scopedKey("extraTabsExpanded"))==="1");
function registerExtraTab(button){const nav=document.querySelector("#extraTabsNav");nav.append(button);extraTabsEmpty.hidden=nav.children.length>0;}
let activeClassGroupId=null, classChatChannel=null, chatReplyTarget=null;
const extraTabGroups=[
 {title:"Учёба",description:"Задания, календарные даты и учебные инструменты",tabs:[["homework","✎","Домашние задания"],["holidays","☼","Праздники и каникулы"],["school2","✦","Учебный центр"]]},
 {title:"Общение",description:"Всё, что связано с классом",tabs:[["chat","▤","Чат класса"],["members","♙","Участники"],["notifications","♧","Уведомления"]]},
 {title:"Личное",description:"История и оформление приложения",tabs:[["history","↺","История изменений"],["profile","◉","Мой профиль"],["interfaceSettings","☷","Настройки интерфейса"],["optimization","⌁","Оптимизация"]]},
 {title:"Администрирование",description:"Инструменты управления доступны по роли",tabs:[["management","⚙","Управление классом"]]}
];
let extraTabsHandlersBound=false;
function setupExtraTabs(){
 const nav=document.querySelector("#extraTabsNav");nav.innerHTML="";
 const groups=extraTabGroups.map(group=>({...group,tabs:[...group.tabs]}));
 if(currentUser?.id==="74aceade-0c98-428a-a4b3-aeadc0dcd7d5")groups.push({title:"Панель создателя",description:"Глобальные настройки и контроль платформы",tabs:[["controlCenter","⌘","Центр управления"]]});
 groups.forEach(group=>{
  const section=document.createElement("section");section.className="extra-tab-group";
  const head=document.createElement("div");head.className="extra-tab-group-head";
  const title=document.createElement("h3");title.textContent=group.title;
  const description=document.createElement("p");description.textContent=group.description;
  head.append(title,description);section.append(head);
  const items=document.createElement("div");items.className="extra-tab-group-items";items.setAttribute("role","group");items.setAttribute("aria-label",group.title);
  group.tabs.forEach(([key,icon,label])=>{const b=document.createElement("button");b.type="button";b.className="tab-btn";b.dataset.tab=key;b.innerHTML="<span aria-hidden='true'>"+icon+"</span>"+label;b.addEventListener("click",()=>activateTab(key));items.append(b);});
  section.append(items);nav.append(section);
 });
 extraTabsEmpty.hidden=nav.children.length>0;
 document.querySelector("#classAccessPanel")?.setAttribute("data-management-panel","true");
 const creator=currentUser?.id==="74aceade-0c98-428a-a4b3-aeadc0dcd7d5";
 if(creator){const ga=document.querySelector("#globalAdminArea"),target=document.querySelector("#controlCenterContent");if(ga&&target&&!target.contains(ga))target.append(ga);}
 const manage=document.querySelector("#managementView");const access=document.querySelector("#classAccessPanel");
 if(manage&&access&&!manage.contains(access))manage.append(access);
 // История расписания остаётся внутри раскрывающегося раздела расписания.
 // Отдельная вкладка «История» использует собственный список и кнопку обновления.
 if(!extraTabsHandlersBound){
 document.querySelector("#openClassManagement")?.addEventListener("click",()=>{const creator=currentUser?.id==="74aceade-0c98-428a-a4b3-aeadc0dcd7d5";if(creator){activateTab("controlCenter");setTimeout(()=>document.querySelector("#adminClassList")?.scrollIntoView({behavior:"smooth",block:"start"}),80);return;}const p=document.querySelector("#classAccessPanel");if(p){p.hidden=false;p.scrollIntoView({behavior:"smooth",block:"start"});}});
 document.querySelector("#openProfileFromTab")?.addEventListener("click",()=>document.querySelector("#profileOpen").click());
 document.querySelector("#refreshClassNotifications")?.addEventListener("click",loadClassNotifications);
 
 document.querySelector("#controlCenterClose")?.addEventListener("click",()=>activateTab("calendar"));
 document.querySelector("#controlCenterRefresh")?.addEventListener("click",()=>loadPlatformRoles());
 document.querySelector("#refreshPlatformActivity")?.addEventListener("click",loadPlatformActivity);
 document.querySelector("#platformAnnouncementForm")?.addEventListener("submit",sendPlatformAnnouncement);
 document.querySelector("#installAppOpen")?.addEventListener("click",()=>document.querySelector("#installHelp").hidden=false);
 document.querySelector("#installHelpClose")?.addEventListener("click",()=>document.querySelector("#installHelp").hidden=true);
 document.querySelector("#installHelpDone")?.addEventListener("click",()=>document.querySelector("#installHelp").hidden=true);
 document.querySelector("#refreshHistoryExtra")?.addEventListener("click",loadHistoryExtra);
 extraTabsHandlersBound=true;
 }
}
async function loadHistoryExtra(){
 const host=document.querySelector("#historyListExtra");if(!host)return;
 if(!currentUser){host.textContent="Войди в аккаунт, чтобы видеть личную историю.";return;}
 const {data,error}=await db.from("user_activity_history").select("id,source_table,record_id,operation,old_data,new_data,changed_at").order("changed_at",{ascending:false}).limit(80);
 if(error){host.textContent="Не удалось загрузить историю: "+error.message;return;}
 host.innerHTML="";
 if(!data?.length){host.innerHTML='<div class="empty">Изменений пока нет.</div>';return;}
 data.forEach(item=>{const card=document.createElement("article");card.className="history-item";const head=document.createElement("div");head.className="history-head";const title=document.createElement("strong");title.textContent=(item.source_table==="user_schedule_entries"?"Урок · ":"Событие · ")+({INSERT:"Добавлено",UPDATE:"Изменено",DELETE:"Удалено"}[item.operation]||item.operation);const time=document.createElement("time");time.textContent=new Date(item.changed_at).toLocaleString("ru-RU");head.append(title,time);const payload=item.new_data||item.old_data||{};const detail=document.createElement("p");detail.textContent=item.source_table==="user_schedule_entries"?[payload.lesson_date,payload.subject,payload.start_time?.slice(0,5),payload.end_time?.slice(0,5)].filter(Boolean).join(" · "):[payload.event_date,payload.title].filter(Boolean).join(" · ");card.append(head,detail);host.append(card);});
}

async function loadControlCenter(users){
 const host=document.querySelector("#platformStats");if(!host||currentUser?.id!=="74aceade-0c98-428a-a4b3-aeadc0dcd7d5")return;
 const rows=users||platformUsersCache;
 const active=rows.filter(x=>!x.is_blocked).length,blocked=rows.length-active;
 const {data:groups,error}=await db.rpc("admin_list_classes");
 const classCount=error?0:(groups||[]).length;
 const memberCount=(groups||[]).reduce((n,g)=>n+(g.members?.length||0),0);
 host.innerHTML="";
 [[ "Пользователи",rows.length ],["Активные",active],["Отключённые",blocked],["Классы",classCount],["Участия в классах",memberCount]].forEach(([label,value])=>{const card=document.createElement("article");card.className="platform-stat-card";const strong=document.createElement("strong");strong.textContent=String(value);const small=document.createElement("span");small.textContent=label;card.append(strong,small);host.append(card);});
 const audience=document.querySelector("#announcementAudience");if(audience){const current=audience.value;audience.innerHTML='<option value="all">Всем пользователям</option>';(groups||[]).forEach(g=>{const o=document.createElement("option");o.value=String(g.id);o.textContent="Класс "+g.class_name;audience.append(o);});audience.value=[...audience.options].some(o=>o.value===current)?current:"all";}
 await loadPlatformActivity();
}
async function loadPlatformActivity(){
 const host=document.querySelector("#platformActivityList");if(!host)return;
 host.textContent="Загружаю журнал…";
 const {data,error}=await db.rpc("admin_get_platform_activity",{p_limit:60});
 if(error){host.textContent="Не удалось загрузить журнал: "+error.message;return;}
 host.innerHTML="";
 if(!data?.length){host.innerHTML='<div class="empty">Платформенных действий пока нет. Новые изменения будут появляться здесь.</div>';return;}
 const labels={"class_groups.insert":"Создан класс","class_groups.update":"Изменён класс","class_groups.delete":"Удалён класс","class_members.insert":"Пользователь вступил в класс","class_members.delete":"Пользователь удалён из класса","platform_role.insert":"Назначена роль","platform_role.delete":"Снята роль","platform_access.insert":"Ограничен доступ","platform_access.delete":"Доступ восстановлен","announcement.sent":"Отправлено объявление"};
 data.forEach(item=>{const card=document.createElement("article");card.className="history-item";const head=document.createElement("div");head.className="history-head";const title=document.createElement("strong");title.textContent=labels[item.action]||item.action;const time=document.createElement("time");time.textContent=new Date(item.created_at).toLocaleString("ru-RU");head.append(title,time);const detail=document.createElement("p");const d=item.details||{};detail.textContent=[d.class_name,d.title,d.recipient_count?("Получателей: "+d.recipient_count):null,d.user_id?("ID: "+d.user_id.slice(0,8)):null].filter(Boolean).join(" · ")||"Без дополнительных сведений";card.append(head,detail);host.append(card);});
}
async function sendPlatformAnnouncement(e){
 e.preventDefault();const status=document.querySelector("#announcementStatus");const title=document.querySelector("#announcementTitle").value.trim();const body=document.querySelector("#announcementBody").value.trim();const value=document.querySelector("#announcementAudience").value;const groupId=value==="all"?null:Number(value);
 if(!title||!body){status.textContent="Заполни заголовок и текст.";return;}
 const button=document.querySelector("#platformAnnouncementForm button[type=submit]");button.disabled=true;status.textContent="Отправляю…";
 const {data,error}=await db.rpc("admin_broadcast_platform_announcement",{p_title:title,p_body:body,p_group_id:groupId});
 button.disabled=false;
 if(error){status.textContent="Не удалось отправить: "+error.message;return;}
 status.textContent="Объявление отправлено. Получателей: "+data+".";document.querySelector("#platformAnnouncementForm").reset();await loadPlatformActivity();
}

function setExtraStatus(id,msg){const el=document.querySelector("#"+id);if(el)el.textContent=msg;}
function renderProfileSummary(){
 const host=document.querySelector("#profileSummary");if(!host)return;host.innerHTML="";
 const rows=[["Имя",userProfile?.display_name||"Не указано"],["Класс",userProfile?.class_name||"Не указан"],["Почта",currentUser?.email||"Гостевой режим"]];
 rows.forEach(([k,v])=>{const d=document.createElement("div");d.className="profile-summary-row";const a=document.createElement("span");a.textContent=k;const b=document.createElement("strong");b.textContent=v;d.append(a,b);host.append(d);});
}
function renderHolidays(){
 const host=document.querySelector("#holidaysList"),breakHost=document.querySelector("#schoolBreaksList");if(!host||!breakHost)return;
 host.innerHTML="";const year=new Date().getFullYear();
 const all=[];
 Object.entries(fixedHolidays).forEach(([md,title])=>all.push({date:year+"-"+md,title,type:"Праздник"}));
 Object.entries(memorialDates).forEach(([md,title])=>all.push({date:year+"-"+md,title,type:"Памятная дата"}));
 Object.entries(transferDays2027).forEach(([md,title])=>all.push({date:"2027-"+md,title,type:"Перенос"}));
 all.sort((a,b)=>a.date.localeCompare(b.date));
 all.forEach(x=>{const d=document.createElement("article");d.className="holiday-row";const date=document.createElement("time");date.textContent=new Date(x.date+"T12:00:00").toLocaleDateString("ru-RU",{day:"numeric",month:"long",year:"numeric"});const body=document.createElement("div");const title=document.createElement("strong");title.textContent=x.title;const tag=document.createElement("small");tag.textContent=x.type;body.append(title,tag);d.append(date,body);host.append(d);});
 breakHost.innerHTML="";schoolBreaks.forEach(x=>{const d=document.createElement("article");d.className="holiday-row";const date=document.createElement("time");date.textContent=new Date(x.start+"T12:00:00").toLocaleDateString("ru-RU",{day:"numeric",month:"short"})+" — "+new Date(x.end+"T12:00:00").toLocaleDateString("ru-RU",{day:"numeric",month:"short",year:"numeric"});const body=document.createElement("div");const title=document.createElement("strong");title.textContent=x.title;body.append(title);d.append(date,body);breakHost.append(d);});
}
async function loadClassMembers(){
 const host=document.querySelector("#classMembersList");if(!host)return;
 host.innerHTML='<div class="empty">Загружаю пользователей приложения…</div>';
 if(!currentUser){host.innerHTML='<div class="empty">Войди в аккаунт, чтобы увидеть пользователей приложения.</div>';return;}
 const {data:members,error}=await db.rpc("list_app_users");
 if(error){host.textContent="Не удалось загрузить пользователей приложения: "+error.message;return;}
 const rows=Array.isArray(members)?members:[];
 const count=document.querySelector("#memberCount");if(count)count.textContent=String(rows.length);
 host.innerHTML="";
 if(!rows.length){host.innerHTML='<div class="empty">Пока нет зарегистрированных пользователей.</div>';return;}
 rows.forEach(m=>{
  const card=document.createElement("article");card.className="member-row";
  const avatar=document.createElement("span");avatar.className="member-avatar";avatar.textContent=(m.display_name||"П").trim().slice(0,1).toUpperCase();
  const info=document.createElement("div");const name=document.createElement("strong");name.textContent=m.display_name||"Пользователь";
  const meta=document.createElement("small");meta.textContent=m.class_name?("Класс: "+m.class_name):"Пользователь приложения";
  info.append(name,meta);card.append(avatar,info);host.append(card);
 });
}

async function loadCreatorChatOptions(){
 const wrap=document.querySelector("#creatorChatPickerWrap"),picker=document.querySelector("#creatorChatPicker");
 if(!wrap||!picker||currentUser?.id!=="74aceade-0c98-428a-a4b3-aeadc0dcd7d5")return false;
 wrap.hidden=false;picker.disabled=true;picker.innerHTML='<option value="">Загружаю список классов…</option>';
 const {data,error}=await db.rpc("admin_list_classes");
 if(error){picker.innerHTML='<option value="">Не удалось загрузить классы</option>';document.querySelector("#chatMessages").textContent="Не удалось загрузить список чатов: "+error.message;return false;}
 const groups=Array.isArray(data)?data:[];picker.innerHTML="";
 if(!groups.length){picker.innerHTML='<option value="">Классов пока нет</option>';picker.disabled=true;activeClassGroupId=null;return false;}
 groups.forEach(g=>{const o=document.createElement("option");o.value=String(g.id);o.textContent="Чат "+g.class_name;picker.append(o);});
 const preferred=groups.some(g=>String(g.id)===String(activeClassGroupId))?String(activeClassGroupId):String(groups[0].id);
 picker.value=preferred;activeClassGroupId=Number(preferred);picker.disabled=false;
 const selected=groups.find(g=>String(g.id)===preferred);document.querySelector("#chatClassLabel").textContent=selected?.class_name||"Класс";
 return true;
}
document.querySelector("#creatorChatPicker")?.addEventListener("change",async e=>{const id=Number(e.target.value);if(!Number.isFinite(id)||!id)return;activeClassGroupId=id;chatReplyTarget=null;const preview=document.querySelector("#chatReplyPreview");if(preview)preview.hidden=true;const opt=e.target.selectedOptions[0];document.querySelector("#chatClassLabel").textContent=opt?.textContent?.replace(/^Чат /,"")||"Класс";await loadClassChat();});
let classChatLoadToken=0;
async function loadClassChat(){
 const host=document.querySelector("#chatMessages");if(!host)return;
 const loadToken=++classChatLoadToken;
 const creator=currentUser?.id==="74aceade-0c98-428a-a4b3-aeadc0dcd7d5";
 const status=document.querySelector("#chatStatus");
 if(!currentUser){host.innerHTML='<div class="empty">Войди в аккаунт, чтобы открыть чат.</div>';if(status)status.textContent="Сначала войди в аккаунт.";return;}
 if(creator){
  if(status)status.textContent="Загружаю доступные классы…";
  const ok=await loadCreatorChatOptions();
  if(!ok){if(classChatChannel){db.removeChannel(classChatChannel);classChatChannel=null;}if(status)status.textContent="Не удалось подготовить список чатов. Проверь подключение и попробуй снова.";return;}
 }else if(!activeClassGroupId){
  const membershipResult=await db.from("class_members").select("group_id").eq("user_id",currentUser.id).maybeSingle();
  if(membershipResult.error){host.textContent="Не удалось проверить участие в классе: "+membershipResult.error.message;if(status)status.textContent="Ошибка проверки доступа к чату.";return;}
  activeClassGroupId=membershipResult.data?.group_id||null;
 }
 if(!activeClassGroupId){
  host.innerHTML='<div class="empty">Ты пока не состоишь в классе. Попроси владельца прислать приглашение.</div>';
  if(status)status.textContent="Чат доступен только участникам класса.";
  return;
 }
 if(status)status.textContent=creator?"Режим создателя: выбери любой класс и пиши в его чат.":"Сообщения видны только участникам твоего класса.";
 const selectedGroupId=activeClassGroupId;
 host.innerHTML='<div class="empty">Загружаю сообщения…</div>';
 const {data,error}=await db.from("class_messages").select("id,sender_id,body,created_at,reply_to_id").eq("group_id",selectedGroupId).order("created_at",{ascending:true}).limit(100);
 if(loadToken!==classChatLoadToken||selectedGroupId!==activeClassGroupId)return;
 if(error){host.textContent="Не удалось загрузить чат: "+error.message;if(status)status.textContent="Ошибка загрузки сообщений.";return;}
 const ids=[...new Set((data||[]).map(x=>x.sender_id))];let profiles=[],roleRows=[];
 if(ids.length){const p=await db.from("user_profiles").select("user_id,display_name").in("user_id",ids);if(!p.error)profiles=p.data||[];}
 const roleResult=await db.rpc("chat_sender_roles",{p_group_id:selectedGroupId});if(!roleResult.error)roleRows=roleResult.data||[];
 const messageIds=(data||[]).map(x=>x.id);let reactionRows=[];
 if(messageIds.length){const rr=await db.from("class_message_reactions").select("id,message_id,user_id,reaction").in("message_id",messageIds);if(!rr.error)reactionRows=rr.data||[];}
 if(loadToken!==classChatLoadToken||selectedGroupId!==activeClassGroupId)return;
 const names=new Map(profiles.map(x=>[x.user_id,x.display_name||"Участник"]));
 const roles=new Map(roleRows.map(x=>[x.user_id,x]));
 renderClassMessages(data||[],names,roles,reactionRows);
 window.loadSchoolHubChatAttachments?.(messageIds);
 window.loadSchoolHubPolls?.(selectedGroupId);
 if(classChatChannel)db.removeChannel(classChatChannel);
 classChatChannel=db.channel("class-chat-"+selectedGroupId)
  .on("postgres_changes",{event:"*",schema:"public",table:"class_messages",filter:"group_id=eq."+selectedGroupId},()=>loadClassChat())
  .on("postgres_changes",{event:"*",schema:"public",table:"class_message_reactions"},()=>loadClassChat())
  .subscribe();
}
window.schoolLoadClassChat=loadClassChat;
function renderClassMessages(rows,names=new Map(),roles=new Map(),reactionRows=[]){
 const host=document.querySelector("#chatMessages");if(!host)return;host.innerHTML="";
 if(!rows.length){host.innerHTML='<div class="empty">Сообщений пока нет. Начни разговор!</div>';return;}
 const reactionsByMessage=new Map();
 reactionRows.forEach(r=>{const list=reactionsByMessage.get(r.message_id)||[];list.push(r);reactionsByMessage.set(r.message_id,list);});
 rows.forEach(m=>{
  const card=document.createElement("article");card.className="chat-message"+(m.sender_id===currentUser?.id?" own":"");card.dataset.messageId=String(m.id);
  if(m.reply_to_id){
   const parent=rows.find(x=>x.id===m.reply_to_id);
   const quote=document.createElement("div");quote.className="chat-reply-quote";
   quote.textContent=parent?"Ответ на: "+(names.get(parent.sender_id)||"Участник")+" — "+parent.body.slice(0,120):"Ответ на сообщение";
   card.append(quote);
  }
  const body=document.createElement("p");body.textContent=m.body;
  const meta=document.createElement("div");meta.className="chat-message-meta";
  const author=document.createElement("strong");author.className="chat-message-author";author.textContent=m.sender_id===currentUser?.id?"Ты":(names.get(m.sender_id)||"Участник");
  meta.append(author);
  const role=roles.get(m.sender_id);let roleLabel="";
  if(role?.is_platform_creator)roleLabel="Создатель платформы";
  else if(role?.is_platform_admin)roleLabel="Администратор платформы";
  else if(role?.member_role==="owner")roleLabel="Владелец класса";
  else if(role?.member_role==="moderator")roleLabel="Модератор";
  else roleLabel="Участник";
  const badge=document.createElement("span");badge.className="chat-role-badge"+(role?.is_platform_creator?" creator":role?.is_platform_admin?" admin":"");badge.textContent=roleLabel;meta.append(badge);
  const date=document.createElement("small");date.className="chat-message-date";date.textContent=new Date(m.created_at).toLocaleString("ru-RU",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});
  const tools=document.createElement("div");tools.className="chat-message-tools";
  const reply=document.createElement("button");reply.type="button";reply.className="chat-tool-btn";reply.textContent="↩ Ответить";
  reply.addEventListener("click",()=>{chatReplyTarget={id:m.id,body:m.body,author:author.textContent};const preview=document.querySelector("#chatReplyPreview");const text=document.querySelector("#chatReplyText");if(text)text.textContent="Ответ для "+author.textContent+": "+m.body.slice(0,100);if(preview)preview.hidden=false;document.querySelector("#chatMessageInput")?.focus();});
  tools.append(reply);
  const messageReactions=reactionsByMessage.get(m.id)||[];
  ["👍","❤️","😂","👏"].forEach(emoji=>{
   const own=messageReactions.find(r=>r.user_id===currentUser?.id&&r.reaction===emoji);
   const count=messageReactions.filter(r=>r.reaction===emoji).length;
   const button=document.createElement("button");button.type="button";button.className="chat-reaction"+(own?" active":"");button.textContent=emoji+(count?" "+count:"");
   button.setAttribute("aria-label",emoji+" "+count);
   button.addEventListener("click",async()=>{
    button.disabled=true;
    const result=own?await db.from("class_message_reactions").delete().eq("id",own.id):await db.from("class_message_reactions").insert({message_id:m.id,user_id:currentUser.id,reaction:emoji});
    if(result.error){setExtraStatus("chatStatus","Не удалось сохранить реакцию: "+result.error.message);button.disabled=false;return;}
    await loadClassChat();
   });
   tools.append(button);
  });
  card.append(body,meta,date,tools);host.append(card);
 });
 host.scrollTop=host.scrollHeight;
}
document.querySelector("#chatReplyCancel")?.addEventListener("click",()=>{chatReplyTarget=null;const preview=document.querySelector("#chatReplyPreview");if(preview)preview.hidden=true;});
document.querySelector("#chatForm")?.addEventListener("submit",async e=>{
 e.preventDefault();
 const field=document.querySelector("#chatMessageInput"),body=field.value.trim();
 if(!currentUser){setExtraStatus("chatStatus","Сначала войди в аккаунт.");return;}
 if(!body)return;
 if(!activeClassGroupId){await loadClassChat();if(!activeClassGroupId){setExtraStatus("chatStatus","Нет доступа к чату: сначала вступи в класс.");return;}}
 const button=e.submitter||document.querySelector("#chatForm button[type=submit]");
 if(button)button.disabled=true;
 const {error}=await db.from("class_messages").insert({group_id:activeClassGroupId,sender_id:currentUser.id,body,reply_to_id:chatReplyTarget?.id||null});
 if(button)button.disabled=false;
 if(error){setExtraStatus("chatStatus","Не удалось отправить сообщение: "+error.message);return;}
 field.value="";chatReplyTarget=null;
 const preview=document.querySelector("#chatReplyPreview");if(preview)preview.hidden=true;
 setExtraStatus("chatStatus","Сообщение отправлено.");
 await loadClassChat();
});
async function loadClassNotifications(){
 const host=document.querySelector("#classNotificationsList");if(!host)return;if(!currentUser){host.innerHTML='<div class="empty">Войди в аккаунт, чтобы видеть уведомления.</div>';return;}
 const {data,error}=await db.from("class_notifications").select("id,title,body,notification_type,created_at,read_at").eq("user_id",currentUser.id).order("created_at",{ascending:false}).limit(80);
 if(error){host.textContent="Не удалось загрузить уведомления: "+error.message;return;}
 window.schoolUnreadCount=(data||[]).filter(n=>!n.read_at).length;
 const notificationTab=document.querySelector('#extraTabsNav [data-tab="notifications"]');
 if(notificationTab){let badge=notificationTab.querySelector(".tab-badge");if(!badge){badge=document.createElement("b");badge.className="tab-badge";notificationTab.append(badge);}badge.textContent=window.schoolUnreadCount?String(window.schoolUnreadCount):"";badge.hidden=!window.schoolUnreadCount;}
 window.renderDashboard?.();
 host.innerHTML="";
 if(!data?.length){host.innerHTML='<div class="empty">Новых уведомлений пока нет.</div>';return;}
 data.forEach(n=>{const card=document.createElement("article");card.className="notification-row"+(n.read_at?" read":"");const title=document.createElement("strong");title.textContent=n.title;const body=document.createElement("p");body.textContent=n.body;const date=document.createElement("small");date.textContent=new Date(n.created_at).toLocaleString("ru-RU");card.append(title,body,date);if(!n.read_at){const btn=document.createElement("button");btn.className="ghost";btn.textContent="Прочитано";btn.onclick=async()=>{const {error}=await db.from("class_notifications").update({read_at:new Date().toISOString()}).eq("id",n.id);if(error){setExtraStatus("chatStatus",error.message);return;}loadClassNotifications();};card.append(btn);}host.append(card);});
}

function renderDays(){
 const base=new Date(selected);base.setDate(base.getDate()-((base.getDay()+6)%7));
 const host=document.querySelector("#days");host.innerHTML="";
 for(let i=0;i<7;i++){const d=new Date(base);d.setDate(base.getDate()+i);const b=document.createElement("button");b.className="day"+(iso(d)===iso(selected)?" active":"");b.innerHTML=`<small>${dayNames[d.getDay()]}</small><b>${d.getDate()}</b>`;b.onclick=()=>{selected=d;monthCursor=new Date(d.getFullYear(),d.getMonth(),1);renderDays();renderLessons();};host.append(b);}
 const end=new Date(base);end.setDate(end.getDate()+6);const fmt=d=>d.toLocaleDateString("ru-RU",{day:"numeric",month:"short"});
 document.querySelector("#weekLabel").textContent=fmt(base)+" — "+fmt(end);
 document.querySelector("#dayTitle").textContent=dayFull[selected.getDay()]+", "+selected.toLocaleDateString("ru-RU",{day:"numeric",month:"long"});
}
function shiftWeek(delta){selected=new Date(selected);selected.setDate(selected.getDate()+delta*7);monthCursor=new Date(selected.getFullYear(),selected.getMonth(),1);renderDays();loadSchedule();}
function renderNextLesson(){
 const host=document.querySelector("#nextLessonName");if(!host)return;
 const day=iso(selected),now=Date.now();
 const rows=entries.filter(x=>x.lesson_date===day&&x.status!=="cancelled").sort((a,b)=>a.lesson_number-b.lesson_number);
 const current=rows.find(x=>now>=new Date(day+"T"+x.start_time).getTime()&&now<new Date(day+"T"+x.end_time).getTime());
 const next=rows.find(x=>new Date(day+"T"+x.start_time).getTime()>now);
 const item=current||next;
 const meta=document.querySelector("#nextLessonMeta"),count=document.querySelector("#nextLessonCountdown");
 if(!item){host.textContent=iso(new Date())===day?"Уроков больше нет":"Нет уроков на выбранную дату";meta.textContent=iso(new Date())===day?"Можно отдохнуть или заняться делами":"Выбери другой день";count.textContent="";return;}
 host.textContent=item.subject;
 meta.textContent=(current?"Сейчас идёт":"Начнётся в "+item.start_time.slice(0,5))+(item.room?" · кабинет "+item.room:"");
 const target=current?new Date(day+"T"+item.end_time).getTime():new Date(day+"T"+item.start_time).getTime();
 let seconds=Math.max(0,Math.floor((target-now)/1000));
 const hh=String(Math.floor(seconds/3600)).padStart(2,"0"),mm=String(Math.floor(seconds%3600/60)).padStart(2,"0"),ss=String(seconds%60).padStart(2,"0");
 count.textContent=(current?"До конца урока ":"До начала ")+hh+":"+mm+":"+ss;
}
function renderWeekStats(){
 const host=document.querySelector("#weekStats");if(!host)return;
 const base=new Date(selected);base.setDate(base.getDate()-((base.getDay()+6)%7));const end=new Date(base);end.setDate(end.getDate()+6);
 const rows=entries.filter(x=>x.lesson_date>=iso(base)&&x.lesson_date<=iso(end)&&x.status!=="cancelled");
 const counts={};rows.forEach(x=>counts[x.subject]=(counts[x.subject]||0)+1);
 const sorted=Object.entries(counts).sort((a,b)=>b[1]-a[1]);
 host.innerHTML="";
 if(!sorted.length){host.textContent="Пока нет данных за эту неделю.";return;}
 const max=sorted[0][1];
 sorted.forEach(([name,n])=>{const line=document.createElement("div");line.className="stat-line";const label=document.createElement("span");label.textContent=name;const bar=document.createElement("i");bar.className="stat-track";const fill=document.createElement("b");fill.style.width=(n/max*100)+"%";bar.append(fill);const value=document.createElement("strong");value.textContent=n;line.append(label,bar,value);host.append(line);});
}
function renderLessons(){
 const host=document.querySelector("#lessons");const rows=entries.filter(x=>x.lesson_date===iso(selected)).sort((a,b)=>a.lesson_number-b.lesson_number);host.innerHTML="";
 if(!rows.length){host.innerHTML='<div class="empty">На этот день уроки пока не добавлены.</div>';renderNextLesson();renderWeekStats();return;}
 rows.forEach((x,i)=>{
  if(i&&x.lesson_number>rows[i-1].lesson_number+1){}else if(i){const prev=rows[i-1];const gap=Math.max(0,Math.round((new Date(`2000-01-01T${x.start_time}`)-new Date(`2000-01-01T${prev.end_time}`))/60000));if(gap>0){const br=document.createElement("div");br.className="break";br.textContent=`Перемена · ${gap} мин`;host.append(br);}}
  const el=document.createElement("div");const lessonEnd=new Date(`${x.lesson_date}T${x.end_time}`);const completed=x.status!=="cancelled"&&lessonEnd.getTime()<=Date.now();el.className="lesson"+(x.status==="cancelled"?" cancelled":"")+(completed?" completed":"");
  const n=document.createElement("div");n.className="num";n.textContent=x.lesson_number;const info=document.createElement("div");info.className="info";info.innerHTML=`<div class="subject"></div><div class="meta"></div>${x.status==="cancelled"?'<div class="cancel">УРОК ОТМЕНЁН</div>':""}`;info.querySelector(".subject").textContent=x.subject;info.querySelector(".meta").textContent=x.room?`Кабинет ${x.room}`:"";const time=document.createElement("div");time.className="time";time.textContent=x.start_time.slice(0,5)+"–"+x.end_time.slice(0,5);el.append(n,info,time);if(currentUser&&userProfile?.schedule_mode==="personal"&&navigator.onLine){const actions=document.createElement("div");actions.className="lesson-actions";const edit=document.createElement("button");edit.className="lesson-edit";edit.type="button";edit.textContent="Изм.";edit.title="Изменить урок";edit.onclick=()=>openLessonEditor(x);const del=document.createElement("button");del.className="lesson-delete";del.textContent="×";del.title="Удалить урок";del.onclick=async()=>{if(!confirm("Удалить этот урок из твоего расписания?"))return;const {error}=await db.from("user_schedule_entries").delete().eq("id",x.id);if(error){alert("Не удалось удалить урок: "+error.message);return;}await loadSchedule();};actions.append(edit,del);el.append(actions);}host.append(el);
 });
 renderNextLesson();renderWeekStats();
}
function renderBells(){
 const minutes=time=>{const [h,m]=time.split(":").map(Number);return h*60+m;};
 document.querySelector("#bells").innerHTML=bellTimes.map((t,i)=>{const breakLength=i<bellTimes.length-1?minutes(bellTimes[i+1][0])-minutes(t[1]):0;return `<div class="bell-item"><div class="bell"><span>${i+1} урок</span><b>${t[0]}–${t[1]}</b></div>${breakLength>0?`<div class="bell-break">Перемена · ${breakLength} мин</div>`:""}</div>`;}).join("");
}
async function loadSchedule(){
 const start=new Date(selected);start.setDate(start.getDate()-((start.getDay()+6)%7));const end=new Date(start);end.setDate(end.getDate()+6);const cacheKey="scheduleCache_"+cacheScope();const saved=readStore(cacheKey,[]);const from=iso(start),to=iso(end);const cachedWeek=saved.filter(x=>x.lesson_date>=from&&x.lesson_date<=to);
 if(!navigator.onLine){entries=cachedWeek;document.querySelector("#cloudState").textContent=cachedWeek.length?"Офлайн · сохранённое расписание":"Офлайн · эта неделя ещё не загружена";renderLessons();scheduleSmartNotifications();loadHistory();return;}
 document.querySelector("#cloudState").textContent="Синхронизация…";const {data,error}=await (currentUser&&userProfile?.schedule_mode==="personal"?db.from("user_schedule_entries").select("*").gte("lesson_date",from).lte("lesson_date",to).order("lesson_date").order("lesson_number"):db.from("schedule_entries").select("*").eq("class_name","10А").gte("lesson_date",from).lte("lesson_date",to).order("lesson_date").order("lesson_number"));
 if(error){console.error(error);entries=cachedWeek;document.querySelector("#cloudState").textContent=cachedWeek.length?"Нет связи · показана сохранённая неделя":"Ошибка соединения · нет сохранённых данных";renderLessons();scheduleSmartNotifications();loadHistory();return;}
 entries=data||[];saveStore(cacheKey,[...saved.filter(x=>x.lesson_date<from||x.lesson_date>to),...entries]);document.querySelector("#cloudState").textContent="Обновлено из облака";renderLessons();scheduleSmartNotifications();loadHistory();
}
async function loadCloudEvents(){
 const from=new Date(monthCursor.getFullYear(),monthCursor.getMonth(),1);const to=new Date(from.getFullYear(),from.getMonth()+2,0);const cloudKey="calendarCloudEvents_"+(currentUser?"10A":"guest");const personalKey="calendarPersonalEvents_"+cacheScope();cloudEvents=[];personalEvents=[];
 if(!navigator.onLine){cloudEvents=readStore(cloudKey,[]).filter(x=>x.event_date>=iso(from)&&x.event_date<=iso(to));personalEvents=readStore(personalKey,[]).filter(x=>x.event_date>=iso(from)&&x.event_date<=iso(to));}
 else{
  if(!currentUser||userProfile?.schedule_mode==="shared_10a"){const r=await db.from("schedule_events").select("*").eq("class_name","10А").gte("event_date",iso(from)).lte("event_date",iso(to)).order("event_date");if(!r.error){cloudEvents=r.data||[];saveStore(cloudKey,[...readStore(cloudKey,[]).filter(x=>x.event_date<iso(from)||x.event_date>iso(to)),...cloudEvents]);}else cloudEvents=readStore(cloudKey,[]).filter(x=>x.event_date>=iso(from)&&x.event_date<=iso(to));}
  if(currentUser){const [normal,recurring]=await Promise.all([db.from("user_calendar_events").select("*").gte("event_date",iso(from)).lte("event_date",iso(to)).order("event_date"),db.from("user_calendar_events").select("*").in("recurrence",["daily","weekly","monthly"]).lte("event_date",iso(to)).order("event_date")]);if(!normal.error){const combined=[...(normal.data||[]),...(recurring.error?[]:(recurring.data||[]))];personalEvents=[...new Map(combined.map(x=>[x.id,x])).values()];saveStore(personalKey,[...readStore(personalKey,[]).filter(x=>x.event_date<iso(from)||x.event_date>iso(to)),...personalEvents]);}else personalEvents=readStore(personalKey,[]).filter(x=>x.event_date>=iso(from)&&x.event_date<=iso(to));}
 }
 renderCalendar();renderSelectedEvents();scheduleSmartNotifications();loadHistory();
}
function dateKeyParts(date){return iso(date).slice(5);}
function staticEventsForDate(date){
 const key=dateKeyParts(date),year=date.getFullYear(),out=[];
 if(fixedHolidays[key])out.push({title:fixedHolidays[key],kind:"holiday"});
 if(year===2027&&transferDays2027[key])out.push({title:transferDays2027[key],kind:"holiday"});
 if(memorialDates[key])out.push({title:memorialDates[key],kind:"memorial"});
 const day=iso(date);schoolBreaks.filter(x=>day>=x.start&&day<=x.end).forEach(x=>out.push({title:x.title,kind:"vacation",note:x.start===x.end?"":`${new Date(x.start+"T12:00:00").toLocaleDateString("ru-RU",{day:"numeric",month:"long"})} — ${new Date(x.end+"T12:00:00").toLocaleDateString("ru-RU",{day:"numeric",month:"long"})}`}));
 return out;
}
function isRecurringOnDate(event,date){
  const start=new Date(event.event_date+"T12:00:00"),target=new Date(date);target.setHours(12,0,0,0);
  if(target<start)return false;
  const diff=Math.round((target-start)/86400000);
  if(event.recurrence==="daily")return true;
  if(event.recurrence==="weekly")return diff%7===0;
  if(event.recurrence==="monthly")return start.getDate()===target.getDate();
  return event.event_date===iso(target);
 }
 function allEventsForDate(date){
 const key=iso(date);
 const remote=cloudEvents.filter(x=>x.event_date===key).map(x=>({title:x.title,note:x.note,start_time:x.start_time,kind:"plan",source:"cloud"}));
 const personal=personalEvents.filter(x=>x.event_date===key||(["daily","weekly","monthly"].includes(x.recurrence)&&isRecurringOnDate(x,date))).map(x=>({id:x.id,title:x.title,note:x.note,start_time:x.start_time,recurrence:x.recurrence||"none",kind:"plan",source:"personal"}));
 const local=localEvents.filter(x=>x.date===key).map(x=>({...x,kind:"plan",source:"local"}));
 return [...staticEventsForDate(date),...remote,...personal,...local];
}
async function moveCalendarEvent(source,id,newDate){
  if(source==="personal"){
   if(!navigator.onLine)return;
   const {error}=await db.from("user_calendar_events").update({event_date:newDate}).eq("id",id);
   if(error){alert("Не удалось перенести событие: "+error.message);return;}
   await loadCloudEvents();return;
  }
  if(source==="local"){
   localEvents=localEvents.map(x=>x.id===id?{...x,date:newDate}:x);
   saveStore(scopedKey("schoolCalendarEvents"),localEvents);renderCalendar();renderSelectedEvents();
  }
 }
 function renderCalendar(){
 const y=monthCursor.getFullYear(),m=monthCursor.getMonth();document.querySelector("#monthLabel").textContent=monthNames[m]+" "+y;
 const first=new Date(y,m,1),offset=(first.getDay()+6)%7,total=new Date(y,m+1,0).getDate(),host=document.querySelector("#monthGrid");host.innerHTML="";
 for(let i=0;i<offset;i++){const blank=document.createElement("div");blank.className="calendar-cell blank";host.append(blank);}
 for(let n=1;n<=total;n++){
  const d=new Date(y,m,n),events=allEventsForDate(d),cell=document.createElement("button");cell.className="calendar-cell"+(iso(d)===iso(selected)?" selected":"")+(iso(d)===iso(new Date())?" today":"");
  cell.innerHTML=`<span>${n}</span><i class="cell-dots"></i>`;
  const dots=cell.querySelector(".cell-dots");const kinds=[...new Set(events.map(e=>e.kind))];kinds.slice(0,3).forEach(kind=>{const dot=document.createElement("i");dot.className="dot "+(kind==="holiday"||kind==="memorial"?"holiday-dot":kind==="vacation"?"vacation-dot":"plan-dot");dots.append(dot);});
  cell.title=events.map(e=>e.title).join(", ");
  cell.addEventListener("dragover",e=>{e.preventDefault();cell.classList.add("drag-over");});
  cell.addEventListener("dragleave",()=>cell.classList.remove("drag-over"));
  cell.addEventListener("drop",async e=>{e.preventDefault();cell.classList.remove("drag-over");const raw=e.dataTransfer?.getData("text/plain")||"";const [source,id]=raw.split(":");if((source==="personal"||source==="local")&&id)await moveCalendarEvent(source,source==="local"?Number(id):id,iso(d));});
  cell.onclick=()=>{selected=d;renderDays();renderCalendar();renderSelectedEvents();loadSchedule();};host.append(cell);
 }
}
function renderSelectedEvents(){
 const title=document.querySelector("#calendarDayTitle");title.textContent=selected.toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
 const host=document.querySelector("#selectedEvents");const events=allEventsForDate(selected);host.innerHTML="";
 if(!events.length){host.innerHTML='<div class="empty">На эту дату событий нет.</div>';return;}
 events.forEach(e=>{const card=document.createElement("article");card.className="event-card "+e.kind;
  if(e.source==="personal"||e.source==="local"){card.draggable=true;card.title="Перетащи событие на другую дату";card.addEventListener("dragstart",ev=>{ev.dataTransfer?.setData("text/plain",e.source+":"+e.id);if(ev.dataTransfer)ev.dataTransfer.effectAllowed="move";});}
  const top=document.createElement("div");top.className="event-title";top.textContent=e.title;const tag=document.createElement("span");tag.className="event-tag";tag.textContent=e.kind==="holiday"?"Праздник":e.kind==="memorial"?"Памятная дата":e.kind==="vacation"?"Каникулы":"Мой план";card.append(top,tag);if(e.start_time){const time=document.createElement("div");time.className="event-meta";time.textContent=e.start_time.slice(0,5);card.append(time);}if(e.note){const note=document.createElement("div");note.className="event-meta";note.textContent=e.note;card.append(note);}if(e.source==="personal"&&navigator.onLine){const del=document.createElement("button");del.className="delete-btn";del.textContent=e.recurrence&&e.recurrence!=="none"?"Удалить серию":"Удалить";del.onclick=async()=>{const {error}=await db.from("user_calendar_events").delete().eq("id",e.id);if(!error)loadCloudEvents();};card.append(del);}if(e.source==="local"){const del=document.createElement("button");del.className="delete-btn";del.textContent="Удалить";del.onclick=()=>{localEvents=localEvents.filter(x=>x.id!==e.id);saveStore(scopedKey("schoolCalendarEvents"),localEvents);renderCalendar();renderSelectedEvents();};card.append(del);}host.append(card);});
}
function icsEscape(value){return String(value||"").replace(/\\/g,"\\\\").replace(/\r?\n/g,"\\n").replace(/,/g,"\\,").replace(/;/g,"\\;");}
function exportCalendarIcs(){
 const stamp=d=>d.toISOString().replace(/[-:]/g,"").replace(/\.\d{3}Z$/,"Z");
 const lines=["BEGIN:VCALENDAR","VERSION:2.0","PRODID:-//School Hub//Calendar 2.1//RU","CALSCALE:GREGORIAN","METHOD:PUBLISH"];
 const push=(uid,title,date,time,note,allDay=false,recurrence="none")=>{
  const day=String(date||"").replace(/-/g,"");if(!/^\d{8}$/.test(day))return;
  lines.push("BEGIN:VEVENT","UID:"+icsEscape(uid)+"@schoolhub","DTSTAMP:"+stamp(new Date()),allDay?"DTSTART;VALUE=DATE:"+day:"DTSTART:"+day+"T"+String(time||"09:00").replace(":","")+"00");
  if(["daily","weekly","monthly"].includes(recurrence))lines.push("RRULE:FREQ="+({daily:"DAILY",weekly:"WEEKLY",monthly:"MONTHLY"}[recurrence]));
  lines.push("SUMMARY:"+icsEscape(title),"DESCRIPTION:"+icsEscape(note),"END:VEVENT");
 };
 const seen=new Set();
 personalEvents.forEach(e=>{if(seen.has(e.id))return;seen.add(e.id);push("personal-"+e.id,e.title,e.event_date,e.start_time,e.note,!e.start_time,e.recurrence||"none");});
 cloudEvents.forEach((e,i)=>push("class-"+(e.id||i),e.title,e.event_date,e.start_time,e.note,!e.start_time));
 entries.forEach(e=>push("lesson-"+(e.id||e.lesson_date+"-"+e.lesson_number),e.subject,e.lesson_date,e.start_time,"Урок · кабинет "+(e.room||"не указан"),false));
 lines.push("END:VCALENDAR");
 const blob=new Blob([lines.join("\r\n")+"\r\n"],{type:"text/calendar;charset=utf-8"}),url=URL.createObjectURL(blob),a=document.createElement("a");
 a.href=url;a.download="school-hub-calendar.ics";document.body.append(a);a.click();a.remove();URL.revokeObjectURL(url);
}
document.querySelector("#exportCalendarIcs")?.addEventListener("click",exportCalendarIcs);
document.querySelector("#monthPrev").onclick=()=>{monthCursor=new Date(monthCursor.getFullYear(),monthCursor.getMonth()-1,1);renderCalendar();loadCloudEvents();};
document.querySelector("#monthNext").onclick=()=>{monthCursor=new Date(monthCursor.getFullYear(),monthCursor.getMonth()+1,1);renderCalendar();loadCloudEvents();};
document.querySelector("#addEventOpen").onclick=()=>{const f=document.querySelector("#eventForm");f.hidden=!f.hidden;document.querySelector("#eventDate").value=iso(selected);};
document.querySelector("#eventCancel").onclick=()=>{document.querySelector("#eventForm").hidden=true;};
document.querySelector("#eventForm").onsubmit=async e=>{
 e.preventDefault();if(!navigator.onLine){alert("Для изменения календаря подключись к интернету.");return;}const title=document.querySelector("#eventTitle").value.trim();if(!title)return;
 const wantsReminder=document.querySelector("#eventReminder").checked;
 if(wantsReminder&&"Notification"in window&&Notification.permission==="default"){try{await Notification.requestPermission();}catch{}}
 const item={id:Date.now(),title,date:document.querySelector("#eventDate").value,time:document.querySelector("#eventTime").value,note:document.querySelector("#eventNote").value.trim(),recurrence:document.querySelector("#eventRecurrence").value,reminder:wantsReminder};
 if(currentUser){const {error}=await db.from("user_calendar_events").insert({event_date:item.date,title:item.title,start_time:item.time||null,note:item.note||null,recurrence:item.recurrence});if(error){alert("Не удалось сохранить событие: "+error.message);return;}await loadCloudEvents();}else{localEvents.push(item);saveStore("schoolCalendarEvents",localEvents);}selected=new Date(item.date+"T12:00:00");monthCursor=new Date(selected.getFullYear(),selected.getMonth(),1);document.querySelector("#eventForm").reset();document.querySelector("#eventForm").hidden=true;renderCalendar();renderSelectedEvents();scheduleNotifications();
};

async function loadHistory(){
 const host=document.querySelector("#historyList");if(!host)return;
 if(!currentUser){host.textContent="Войди в аккаунт, чтобы видеть историю.";return;}
 const {data,error}=await db.from("user_activity_history").select("id,source_table,record_id,operation,old_data,new_data,changed_at").order("changed_at",{ascending:false}).limit(40);
 if(error){host.textContent="Не удалось загрузить историю: "+error.message;return;}
 host.innerHTML="";
 if(!data?.length){host.innerHTML='<div class="empty">Изменений пока нет.</div>';return;}
 data.forEach(item=>{
  const card=document.createElement("article");card.className="history-item";
  const head=document.createElement("div");head.className="history-head";
  const action=document.createElement("strong");
  const names={INSERT:"Добавлено",UPDATE:"Изменено",DELETE:"Удалено"};
  action.textContent=(item.source_table==="user_schedule_entries"?"Урок · ":"Событие · ")+(names[item.operation]||item.operation);
  const date=document.createElement("time");date.textContent=new Date(item.changed_at).toLocaleString("ru-RU",{day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"});
  head.append(action,date);card.append(head);
  const data=item.new_data||item.old_data||{};
  const detail=document.createElement("p");
  if(item.source_table==="user_schedule_entries"){
   detail.textContent=[data.lesson_date,data.subject,data.start_time?.slice(0,5),data.end_time?.slice(0,5),data.room?"каб. "+data.room:""].filter(Boolean).join(" · ");
  }else{
   detail.textContent=[data.event_date,data.title,data.start_time?.slice(0,5)].filter(Boolean).join(" · ");
  }
  card.append(detail);
  if(item.operation==="UPDATE"&&item.old_data&&item.new_data){
   const before=document.createElement("small");before.textContent="Было: "+(item.old_data.subject||item.old_data.title||"—");
   const after=document.createElement("small");after.textContent="Стало: "+(item.new_data.subject||item.new_data.title||"—");
   card.append(before,after);
  }
  host.append(card);
 });
}
document.querySelector("#refreshHistory").onclick=loadHistory;

function mondayOf(value){
 const d=new Date(value+"T12:00:00");d.setDate(d.getDate()-((d.getDay()+6)%7));return d;
}
function parseRecognizedSchedule(raw){
 const rows=[],lines=raw.split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 const days={"пн":0,"понедельник":0,"вт":1,"вторник":1,"ср":2,"среда":2,"чт":3,"четверг":3,"пт":4,"пятница":4,"сб":5,"суббота":5,"вс":6,"воскресенье":6};
 for(const line of lines){
  const normalized=line.replace(/\s*\|\s*/g," ");
  const m=normalized.match(/^(Пн|Понедельник|Вт|Вторник|Ср|Среда|Чт|Четверг|Пт|Пятница|Сб|Суббота|Вс|Воскресенье)\s+(\d{1,2})\s+(.+?)\s+(\d{1,2}:\d{2})\s*[-–—]\s*(\d{1,2}:\d{2})(?:\s+(?:каб\.?\s*)?([A-Za-zА-Яа-яЁё0-9-]+))?$/i);
  if(!m)continue;
  const weekday=days[m[1].toLowerCase()],start=m[4],end=m[5];
  if(weekday===undefined)continue;
  const subject=m[3].replace(/\s+/g," ").trim();
  if(!subject)continue;
  rows.push({weekday,lesson_number:Number(m[2]),subject,start_time:start,end_time:end,room:m[6]||null});
 }
 return rows;
}
document.querySelector("#schedulePhoto").onchange=async e=>{
 const file=e.target.files?.[0];if(!file)return;
 const status=document.querySelector("#ocrStatus"),textArea=document.querySelector("#ocrText");
 if(!window.Tesseract){status.textContent="Модуль распознавания не загрузился. Проверь интернет и обнови страницу.";return;}
 status.textContent="Распознаю фото… Это может занять некоторое время.";
 try{
  const result=await Tesseract.recognize(file,"rus+eng",{logger:m=>{if(m.status==="recognizing text")status.textContent="Распознавание: "+Math.round(m.progress*100)+"%";}});
  textArea.value=result.data.text||"";
  status.textContent="Готово. Проверь распознанный текст и при необходимости поправь его.";
  document.querySelector("#ocrImport").disabled=false;
 }catch(error){status.textContent="Не удалось распознать изображение: "+error.message;}
};
document.querySelector("#ocrImport").onclick=async()=>{
 const status=document.querySelector("#ocrStatus");
 if(!currentUser||userProfile?.schedule_mode!=="personal"){status.textContent="Импорт доступен в личном расписании после входа в аккаунт.";return;}
 const startValue=document.querySelector("#ocrWeekStart").value;
 if(!startValue){status.textContent="Укажи понедельник недели, для которой распознано расписание.";return;}
 const rows=parseRecognizedSchedule(document.querySelector("#ocrText").value);
 if(!rows.length){status.textContent="Не нашёл строк в нужном формате. Исправь текст: Пн | номер | предмет | 08:00-08:40 | кабинет.";return;}
 const monday=mondayOf(startValue);
 const payload=rows.map(row=>{const d=new Date(monday);d.setDate(d.getDate()+row.weekday);return {lesson_date:iso(d),lesson_number:row.lesson_number,subject:row.subject,start_time:row.start_time,end_time:row.end_time,room:row.room};});
 status.textContent="Добавляю "+payload.length+" уроков…";
 const {error}=await db.from("user_schedule_entries").insert(payload);
 if(error){status.textContent="Ошибка импорта: "+error.message;return;}
 status.textContent="Импортировано уроков: "+payload.length+".";
 await loadSchedule();await loadHistory();
};
function notifySmart(title,body,tag){
 if(!("Notification" in window)||Notification.permission!=="granted")return;
 const key=scopedKey("smartNotice_"+tag);
 if(localStorage.getItem(key))return;
 localStorage.setItem(key,"1");
 navigator.serviceWorker?.ready.then(reg=>reg.showNotification(title,{body,tag,icon:"./calendar-icon.svg"})).catch(()=>{try{new Notification(title,{body,tag});}catch{}});
}
function scheduleSmartNotifications(){
 reminderTimers.forEach(clearTimeout);reminderTimers=[];
 if(!("Notification" in window)||Notification.permission!=="granted"||localStorage.getItem(scopedKey("smartNotificationsEnabled"))==="false")return;
 const now=Date.now(),limit=now+24*60*60*1000;
 entries.filter(x=>x.status!=="cancelled").forEach(x=>{
  const at=new Date(x.lesson_date+"T"+x.start_time).getTime()-10*60*1000;
  if(at>now&&at<limit){
   const tag="lesson_"+x.id+"_"+x.lesson_date;
   const timer=setTimeout(()=>notifySmart("Скоро урок: "+x.subject,(x.start_time.slice(0,5))+(x.room?" · кабинет "+x.room:""),tag),at-now);
   reminderTimers.push(timer);
  }
 });
 const events=[...personalEvents,...localEvents.map(x=>({id:x.id,event_date:x.date,title:x.title,start_time:x.time}))];
 events.forEach(x=>{
  if(!x.start_time)return;
  const at=new Date(x.event_date+"T"+x.start_time).getTime()-10*60*1000;
  if(at>now&&at<limit){
   const tag="event_"+x.id+"_"+x.event_date;
   const timer=setTimeout(()=>notifySmart("Скоро событие: "+x.title,"Начало в "+x.start_time.slice(0,5),tag),at-now);
   reminderTimers.push(timer);
  }
 });
}
function scheduleNotifications(){scheduleSmartNotifications();}
document.querySelector("#enableSmartNotifications").onclick=async()=>{
 const status=document.querySelector("#smartNotificationStatus");
 if(!("Notification" in window)){status.textContent="Браузер не поддерживает системные уведомления.";return;}
 const permission=await Notification.requestPermission();
 if(permission!=="granted"){status.textContent="Разрешение не предоставлено.";return;}
 localStorage.setItem(scopedKey("smartNotificationsEnabled"),"true");
 status.textContent="Умные напоминания включены: за 10 минут до уроков и событий.";
 scheduleSmartNotifications();
};
document.querySelector("#disableSmartNotifications").onclick=()=>{
 localStorage.setItem(scopedKey("smartNotificationsEnabled"),"false");
 reminderTimers.forEach(clearTimeout);reminderTimers=[];
 document.querySelector("#smartNotificationStatus").textContent="Умные напоминания выключены.";
};
document.querySelector("#noteForm").onsubmit=e=>{e.preventDefault();const title=document.querySelector("#noteTitle").value.trim(),body=document.querySelector("#noteBody").value.trim();if(!title||!body)return;notes.unshift({id:Date.now(),title,body,created:new Date().toISOString()});saveStore(scopedKey("schoolCalendarNotes"),notes);document.querySelector("#noteForm").reset();renderNotes();window.syncSchoolNotes?.(notes);};
function renderNotes(){
 const host=document.querySelector("#notesList");host.innerHTML="";if(!notes.length){host.innerHTML='<div class="empty">Заметок пока нет. Добавь первую выше.</div>';return;}
 notes.forEach(n=>{const card=document.createElement("article");card.className="note-card";const title=document.createElement("h3");title.textContent=n.title;const body=document.createElement("p");body.textContent=n.body;const date=document.createElement("small");date.textContent=new Date(n.created).toLocaleDateString("ru-RU");const del=document.createElement("button");del.className="delete-btn";del.textContent="Удалить";del.onclick=()=>{notes=notes.filter(x=>x.id!==n.id);saveStore(scopedKey("schoolCalendarNotes"),notes);renderNotes();window.syncSchoolNotes?.(notes);};card.append(title,body,date,del);host.append(card);});
}
window.setSchoolNotes = rows => {notes=Array.isArray(rows)?rows:[];renderNotes();};
window.addEventListener("schoolhub:notes-synced",renderNotes);
let globalSearchTimer=null;
 async function runGlobalSearch(query){
  const host=document.querySelector("#globalSearchResults");if(!host)return;host.replaceChildren();
  const q=query.trim().toLocaleLowerCase("ru-RU");if(q.length<2){host.hidden=true;return;}host.hidden=false;
  const results=[];
  const add=(type,title,detail,tab)=>{if((title+" "+detail).toLocaleLowerCase("ru-RU").includes(q))results.push({type,title,detail,tab});};
  entries.forEach(x=>add("Урок",x.subject,[x.lesson_date,x.start_time,x.room].filter(Boolean).join(" · "),"schedule"));
  personalEvents.forEach(x=>add("Событие",x.title,[x.event_date,x.note].filter(Boolean).join(" · "),"calendar"));
  cloudEvents.forEach(x=>add("Событие класса",x.title,[x.event_date,x.note].filter(Boolean).join(" · "),"calendar"));
  notes.forEach(x=>add("Заметка",x.title,x.body||"","notes"));
  if(currentUser&&navigator.onLine){
   const [hw,nt]=await Promise.all([db.from("class_homework").select("subject,title,description,due_at").ilike("title","%"+query.trim().replace(/[%_]/g,"") +"%").limit(15),db.from("personal_notes").select("title,body").eq("user_id",currentUser.id).ilike("title","%"+query.trim().replace(/[%_]/g,"")+"%").limit(15)]);
   if(!hw.error)(hw.data||[]).forEach(x=>add("Задание",x.title,[x.subject,x.description,x.due_at].filter(Boolean).join(" · "),"homework"));
   if(!nt.error)(nt.data||[]).forEach(x=>add("Заметка",x.title,x.body||"","notes"));
  }
  host.replaceChildren();
  results.slice(0,30).forEach(r=>{const b=document.createElement("button");b.type="button";b.className="global-search-result";const strong=document.createElement("strong");strong.textContent=r.title;const small=document.createElement("small");small.textContent=r.type+" · "+r.detail;b.append(strong,small);b.onclick=()=>{host.hidden=true;document.querySelector("#globalSearchInput").value="";activateTab(r.tab);};host.append(b);});
  if(!results.length){const empty=document.createElement("p");empty.className="empty";empty.textContent="Ничего не найдено.";host.append(empty);}
 }
 document.querySelector("#searchToggle")?.addEventListener("click",()=>{const panel=document.querySelector("#globalSearchPanel"),button=document.querySelector("#searchToggle");panel.hidden=!panel.hidden;button.setAttribute("aria-expanded",String(!panel.hidden));if(!panel.hidden)document.querySelector("#globalSearchInput")?.focus();else document.querySelector("#globalSearchResults").hidden=true;});
 document.querySelector("#globalSearchInput")?.addEventListener("input",e=>{clearTimeout(globalSearchTimer);const value=e.target.value;globalSearchTimer=setTimeout(()=>runGlobalSearch(value),220);});
 document.querySelector("#todayMode").onclick=()=>{selected=new Date();selected.setHours(0,0,0,0);monthCursor=new Date(selected.getFullYear(),selected.getMonth(),1);renderDays();renderCalendar();renderSelectedEvents();loadSchedule();activateTab("schedule");};
document.querySelector("#addLessonOpen").onclick=()=>{const form=document.querySelector("#lessonForm");if(!form.hidden&&editingLessonId===null){form.hidden=true;return;}editingLessonId=null;form.reset();document.querySelector("#lessonDate").value=iso(selected);document.querySelector("#lessonMessage").textContent="";document.querySelector("#lessonForm button[type=submit]").textContent="Добавить в расписание";document.querySelector("#addLessonOpen").textContent="＋ Добавить урок";form.hidden=false;};
function openLessonEditor(x){editingLessonId=x.id;document.querySelector("#lessonDate").value=x.lesson_date;document.querySelector("#lessonNumber").value=x.lesson_number;document.querySelector("#lessonSubject").value=x.subject;document.querySelector("#lessonRoom").value=x.room||"";document.querySelector("#lessonStart").value=x.start_time.slice(0,5);document.querySelector("#lessonEnd").value=x.end_time.slice(0,5);document.querySelector("#lessonMessage").textContent="Изменения сохранятся только в твоём расписании.";document.querySelector("#lessonForm button[type=submit]").textContent="Сохранить изменения";document.querySelector("#addLessonOpen").textContent="＋ Добавить другой урок";document.querySelector("#lessonForm").hidden=false;document.querySelector("#lessonForm").scrollIntoView({behavior:"smooth",block:"nearest"});}
document.querySelector("#lessonCancel").onclick=()=>{editingLessonId=null;document.querySelector("#lessonForm").reset();document.querySelector("#lessonForm").hidden=true;document.querySelector("#addLessonOpen").textContent="＋ Добавить урок";};
document.querySelector("#lessonForm").onsubmit=async e=>{e.preventDefault();if(!navigator.onLine){document.querySelector("#lessonMessage").textContent="Для изменения расписания подключись к интернету.";return;}const p={lesson_date:document.querySelector("#lessonDate").value,lesson_number:Number(document.querySelector("#lessonNumber").value),subject:document.querySelector("#lessonSubject").value.trim(),room:document.querySelector("#lessonRoom").value.trim()||null,start_time:document.querySelector("#lessonStart").value,end_time:document.querySelector("#lessonEnd").value};if(p.end_time<=p.start_time){document.querySelector("#lessonMessage").textContent="Время окончания должно быть позже начала.";return;}const query=editingLessonId===null?db.from("user_schedule_entries").insert(p):db.from("user_schedule_entries").update(p).eq("id",editingLessonId);const {error}=await query;if(error){document.querySelector("#lessonMessage").textContent="Не удалось сохранить: "+error.message;return;}editingLessonId=null;document.querySelector("#lessonForm").reset();document.querySelector("#lessonForm").hidden=true;document.querySelector("#addLessonOpen").textContent="＋ Добавить урок";selected=new Date(p.lesson_date+"T12:00:00");renderDays();await loadSchedule();};
document.querySelector("#refresh").onclick=loadSchedule;
document.querySelector("#prevWeek").onclick=()=>shiftWeek(-1);
document.querySelector("#nextWeek").onclick=()=>shiftWeek(1);
db.channel("schedule-live").on("postgres_changes",{event:"*",schema:"public",table:"schedule_entries"},()=>{if(!currentUser||userProfile?.schedule_mode==="shared_10a")loadSchedule();}).subscribe();
db.channel("my-schedule-live").on("postgres_changes",{event:"*",schema:"public",table:"user_schedule_entries"},()=>{if(currentUser&&userProfile?.schedule_mode==="personal")loadSchedule();}).subscribe();
db.channel("calendar-live").on("postgres_changes",{event:"*",schema:"public",table:"schedule_events"},()=>loadCloudEvents()).subscribe();

async function getProfile(user){const {data,error}=await db.from("user_profiles").select("*").eq("user_id",user.id).maybeSingle();if(error)throw error;return data;}
async function checkMyAppAccess(){const {data,error}=await db.rpc("check_my_app_access");if(error){console.error("Проверка доступа не удалась",error);return null;}return data===true;}
async function lockOutBlockedUser(){await db.auth.signOut();currentUser=null;userProfile=null;activeClassGroupId=null;document.querySelector("#appShell").hidden=true;document.querySelector("#setupGate").hidden=true;document.querySelector("#authGate").hidden=false;document.querySelector("#authMessage").textContent="Доступ к приложению отключён создателем. Если это ошибка, обратись к владельцу приложения.";}

async function loadClassAccess(){
 const panel=document.querySelector("#classAccessPanel");
 if(!currentUser||!navigator.onLine){panel.hidden=true;activeClassGroupId=null;return;}
 panel.hidden=false;
 const {data:isAdmin,error:adminError}=await db.rpc("is_app_admin");
 if(adminError){document.querySelector("#classRoleLabel").textContent="Проверка прав не удалась";return;}
 const isCreator=currentUser.id==="74aceade-0c98-428a-a4b3-aeadc0dcd7d5";
 document.querySelector("#globalAdminArea").hidden=!isAdmin;
 
 if(isCreator){const ga=document.querySelector("#globalAdminArea"),target=document.querySelector("#controlCenterContent");if(ga&&target&&!target.contains(ga))target.append(ga);panel.hidden=true;}
 document.querySelector("#ownerClassArea").hidden=true;
 document.querySelector("#joinClassArea").hidden=isAdmin;
 document.querySelector("#classRoleLabel").textContent=isCreator?"Создатель платформы":isAdmin?"Администратор платформы":"Участник";
 document.querySelector("#classAccessPanel .panel-head h2").textContent=isCreator?"Панель создателя платформы":isAdmin?"Управление приложением":"Класс "+(userProfile?.class_name||"");
 if(isAdmin){await loadPlatformRoles();const {data:adminMembership}=await db.from("class_members").select("group_id,member_role").eq("user_id",currentUser.id).maybeSingle();activeClassGroupId=adminMembership?.group_id||null;await loadAdminClasses();return;}
 const {data:membership,error}=await db.from("class_members").select("group_id,member_role").eq("user_id",currentUser.id).maybeSingle();
 if(error){document.querySelector("#classRoleLabel").textContent="Проверка доступа не удалась";return;}
 if(membership){activeClassGroupId=membership.group_id;const owner=membership.member_role==="owner";document.querySelector("#ownerClassArea").hidden=!owner;document.querySelector("#joinClassArea").hidden=true;document.querySelector("#classRoleLabel").textContent=(owner?"Владелец · ":"Участник ")+(userProfile?.class_name||"");document.querySelector("#chatClassLabel").textContent=userProfile?.class_name||"Класс";}else{activeClassGroupId=null;document.querySelector("#ownerClassArea").hidden=true;document.querySelector("#joinClassArea").hidden=false;}
} 

async function loadPlatformRoles(){
 const list=document.querySelector("#platformRoleList"), userSelect=document.querySelector("#platformRoleUser"), form=document.querySelector("#platformRoleForm");
 if(!list||!userSelect||!form)return;
 const creator=currentUser?.id==="74aceade-0c98-428a-a4b3-aeadc0dcd7d5";
 form.hidden=!creator;
 list.textContent="Загружаю пользователей…";
 const {data,error}=await db.rpc("admin_list_platform_users");
 if(error){list.textContent="Не удалось загрузить роли: "+error.message;return;}
 userSelect.innerHTML='<option value="">Выбери пользователя…</option>';
 data.forEach(u=>{if(u.role!=="creator"){const o=document.createElement("option");o.value=u.user_id;o.textContent=(u.display_name||"Пользователь")+" · "+u.email;userSelect.append(o);}});
 list.innerHTML="";
 const names={creator:"Создатель платформы",admin:"Администратор платформы",moderator:"Модератор платформы",user:"Участник"};
 data.forEach(u=>{
  const row=document.createElement("article");row.className="request-card";
  const name=document.createElement("strong");name.textContent=u.display_name||"Пользователь";
  const email=document.createElement("small");email.textContent=u.email||"Без email";
  const role=document.createElement("div");role.className="role-pill";role.textContent=names[u.role]||"Участник";
  if(u.role==="creator")role.classList.add("creator-role");
  row.append(name,email,role);
  if(creator&&u.role!=="creator"){
   const actions=document.createElement("div");actions.className="request-actions";
   const edit=document.createElement("button");edit.className="ghost";edit.type="button";edit.textContent="Изменить роль";
   edit.onclick=()=>{userSelect.value=u.user_id;document.querySelector("#platformRoleChoice").value=u.role==="user"?"admin":u.role==="admin"?"moderator":"user";document.querySelector("#platformRoleMessage").textContent="Выбрана учётная запись: "+u.email;};
   actions.append(edit);row.append(actions);
  }
  list.append(row);
 });
 renderPlatformAccessUsers(data);
 platformUsersCache=data||[];await loadControlCenter(platformUsersCache);
 form.onsubmit=async e=>{
  e.preventDefault();const userId=userSelect.value,role=document.querySelector("#platformRoleChoice").value,msg=document.querySelector("#platformRoleMessage");
  if(!userId){msg.textContent="Сначала выбери пользователя.";return;}
  msg.textContent="Сохраняю роль…";
  const {error}=await db.rpc("admin_set_platform_role",{p_user_id:userId,p_role:role});
  if(error){msg.textContent="Не удалось изменить роль: "+error.message;return;}
  msg.textContent="Роль успешно обновлена.";await loadPlatformRoles();
 };
}
function renderPlatformAccessUsers(users){
 const host=document.querySelector("#platformUserAccessList"),search=document.querySelector("#platformUserSearch"),msg=document.querySelector("#platformUserAccessMessage");
 if(!host)return;
 const creator=currentUser?.id==="74aceade-0c98-428a-a4b3-aeadc0dcd7d5";
 const roleNames={creator:"Создатель",admin:"Администратор",moderator:"Модератор",user:"Участник"};
 const draw=()=>{
  const term=(search?.value||"").trim().toLocaleLowerCase("ru-RU");
  const filtered=(users||[]).filter(u=>[u.display_name,u.email,u.class_name].some(v=>String(v||"").toLocaleLowerCase("ru-RU").includes(term)));
  host.innerHTML="";
  if(!filtered.length){host.innerHTML='<div class="empty">Пользователи не найдены.</div>';return;}
  filtered.forEach(u=>{
   const row=document.createElement("article");row.className="platform-user-row";
   const main=document.createElement("div");main.className="platform-user-main";
   const name=document.createElement("strong");name.textContent=u.display_name||"Пользователь";
   const email=document.createElement("small");email.textContent=u.email||"Без электронной почты";
   const details=document.createElement("small");details.textContent=[u.class_name?"Профиль: "+u.class_name:"Класс в профиле не указан",u.class_membership?"Состоит в классе "+u.class_membership:"Не состоит ни в одном классе",roleNames[u.role]||"Участник",u.email_confirmed?"Почта подтверждена":"Почта не подтверждена"].join(" · ");
   const status=document.createElement("span");status.className="platform-user-status"+(u.is_blocked?" blocked":"");status.textContent=u.is_blocked?"Доступ отключён":"Доступ активен";
   main.append(name,email,details,status);row.append(main);
   const created=document.createElement("small");created.className="platform-user-date";created.textContent="Регистрация: "+(u.created_at?new Date(u.created_at).toLocaleDateString("ru-RU"):"—");row.append(created);
   if(creator&&u.role!=="creator"&&u.user_id!==currentUser.id){
    const action=document.createElement("button");action.type="button";action.className=u.is_blocked?"ghost":"delete-btn platform-user-action";action.textContent=u.is_blocked?"Вернуть доступ":"Убрать из приложения";
    action.onclick=async()=>{
     const verb=u.is_blocked?"вернуть доступ пользователю":"отключить пользователя";
     if(!window.confirm("Ты действительно хочешь "+verb+" "+(u.email||u.display_name)+"?"))return;
     action.disabled=true;if(msg)msg.textContent="Обновляю доступ…";
     const {error}=await db.rpc("admin_set_user_access",{p_user_id:u.user_id,p_blocked:!u.is_blocked,p_reason:u.is_blocked?null:"Отключено создателем приложения"});
     if(error){action.disabled=false;if(msg)msg.textContent="Не удалось изменить доступ: "+error.message;return;}
     if(msg)msg.textContent=u.is_blocked?"Доступ восстановлен.":"Пользователь отключён от приложения.";
     await loadPlatformRoles();
    };
    row.append(action);
   }
   host.append(row);
  });
 };
 if(search&&!search.dataset.bound){search.addEventListener("input",draw);search.dataset.bound="1";}
 draw();
}
async function loadAdminClasses(){
 const host=document.querySelector("#adminClassList");
 host.textContent="Загружаю классы…";
 const {data,error}=await db.rpc("admin_list_classes");
 if(error){host.textContent="Не удалось загрузить классы: "+error.message;return;}
 host.innerHTML="";
 const creationHost=document.querySelector("#adminClassCreationRequests");
 if(creationHost){creationHost.innerHTML="";const pending=await db.rpc("admin_list_class_creation_requests");if(pending.error){creationHost.textContent="Не удалось загрузить заявки: "+pending.error.message;}else if(!pending.data?.length){creationHost.innerHTML='<div class="empty">Нет заявок на создание классов.</div>';}else{pending.data.forEach(req=>{const row=document.createElement("article");row.className="request-card";const label=document.createElement("strong");label.textContent=req.class_name;const meta=document.createElement("small");meta.textContent=(req.display_name||"Участник")+" · "+new Date(req.created_at).toLocaleString("ru-RU");const actions=document.createElement("div");actions.className="request-actions";const approve=document.createElement("button");approve.className="primary-btn";approve.type="button";approve.textContent="Одобрить";approve.onclick=async()=>{approve.disabled=true;const {error}=await db.rpc("review_class_creation_request",{p_request_id:req.id,p_approve:true});if(error){alert(error.message);approve.disabled=false;}else await loadAdminClasses();};const reject=document.createElement("button");reject.className="ghost";reject.type="button";reject.textContent="Отклонить";reject.onclick=async()=>{reject.disabled=true;const {error}=await db.rpc("review_class_creation_request",{p_request_id:req.id,p_approve:false});if(error){alert(error.message);reject.disabled=false;}else await loadAdminClasses();};actions.append(approve,reject);row.append(label,meta,actions);creationHost.append(row);});}}
 if(!data?.length){host.innerHTML='<div class="empty">Классов пока нет.</div>';return;}
 data.forEach(group=>{
  const card=document.createElement("article");card.className="request-card";
  const title=document.createElement("strong");title.textContent=group.class_name;
  const meta=document.createElement("small");meta.textContent="Участников: "+group.members.length+" · Заявок: "+group.requests.length;
  const inviteRow=document.createElement("div");inviteRow.className="request-actions";
  const inviteBtn=document.createElement("button");inviteBtn.className="ghost";inviteBtn.type="button";inviteBtn.textContent=group.invite_code?"Сменить код приглашения":"Создать приглашение";
  const inviteInfo=document.createElement("small");inviteInfo.textContent="Приглашение хранится в базе и доступно главному администратору после входа с любого устройства.";
  const inviteLink=document.createElement("input");inviteLink.readOnly=true;inviteLink.hidden=true;
  const copyBtn=document.createElement("button");copyBtn.className="ghost";copyBtn.type="button";copyBtn.textContent="Копировать";copyBtn.hidden=true;
  let saved=readStore("calendarAdminInvite_"+group.id,group.id===1?readStore("calendarOwnerInvite_"+currentUser.id,null):null);
  if(group.invite_code){const url=new URL(window.location.href);url.searchParams.set("join",group.invite_code);saved={code:group.invite_code,link:url.toString()};saveStore("calendarAdminInvite_"+group.id,saved);}
  else if(saved?.code){const url=new URL(window.location.href);url.searchParams.set("join",saved.code);saved.link=url.toString();saveStore("calendarAdminInvite_"+group.id,saved);db.rpc("admin_store_class_invite",{p_group_id:group.id,p_code:saved.code}).then(({error})=>{if(error)console.warn("Не удалось перенести старое приглашение в аккаунт",error);});}
  if(saved?.link){inviteLink.value=saved.link;inviteLink.hidden=false;copyBtn.hidden=false;inviteInfo.textContent="Код: "+saved.code+" · Сохранён в аккаунте администратора.";}
  inviteBtn.onclick=async()=>{
   if(!window.confirm("Создать новый код для класса "+group.class_name+"? Старое приглашение перестанет работать."))return;
   inviteBtn.disabled=true;
   const {data:code,error}=await db.rpc("rotate_my_class_join_code",{p_group_id:group.id});
   inviteBtn.disabled=false;
   if(error){inviteInfo.textContent="Ошибка: "+error.message;return;}
   const url=new URL(window.location.href);url.searchParams.set("join",code);
   inviteLink.value=url.toString();inviteLink.hidden=false;copyBtn.hidden=false;
   saveStore("calendarAdminInvite_"+group.id,{code,link:url.toString()});
   inviteInfo.textContent="Код и ссылка сохранены в аккаунте администратора и доступны после входа с другого устройства.";
  };
  copyBtn.onclick=async()=>{try{await navigator.clipboard.writeText(inviteLink.value);inviteInfo.textContent="Ссылка скопирована.";}catch{inviteLink.focus();inviteLink.select();inviteInfo.textContent="Скопируй выделенную ссылку вручную.";}};
  inviteRow.append(inviteBtn,copyBtn);card.append(title,meta,inviteRow,inviteLink,inviteInfo);
  if(group.requests.length){
   const reqHead=document.createElement("small");reqHead.textContent="Заявки:";
   card.append(reqHead);
   group.requests.forEach(req=>{
    const line=document.createElement("div");line.className="request-actions";
    const label=document.createElement("span");label.textContent=req.display_name||"Участник";
    const yes=document.createElement("button");yes.className="primary-btn";yes.type="button";yes.textContent="Одобрить";
    yes.onclick=async()=>{const {error}=await db.rpc("review_class_join_request",{p_request_id:req.id,p_approve:true});if(error)alert(error.message);else await loadAdminClasses();};
    const no=document.createElement("button");no.className="ghost";no.type="button";no.textContent="Отклонить";
    no.onclick=async()=>{const {error}=await db.rpc("review_class_join_request",{p_request_id:req.id,p_approve:false});if(error)alert(error.message);else await loadAdminClasses();};
    line.append(label,yes,no);card.append(line);
   });
  }
  const membersHead=document.createElement("small");membersHead.textContent="Участники:";
  card.append(membersHead);
  if(!group.members.length){const none=document.createElement("small");none.textContent="Пока нет участников.";card.append(none);}
  group.members.forEach(member=>{
   const line=document.createElement("div");line.className="request-actions";
   const label=document.createElement("span");label.textContent=member.display_name;
   const remove=document.createElement("button");remove.className="ghost";remove.type="button";remove.textContent="Исключить";
   remove.onclick=async()=>{
    if(!window.confirm("Исключить "+member.display_name+" из класса "+group.class_name+"?"))return;
    const {error}=await db.rpc("admin_remove_class_member",{p_group_id:group.id,p_user_id:member.user_id});
    if(error)alert(error.message);else await loadAdminClasses();
   };
   line.append(label,remove);card.append(line);
  });
  const del=document.createElement("button");del.className="ghost";del.type="button";del.textContent="Удалить класс";
  del.onclick=async()=>{
   if(!window.confirm("Удалить класс "+group.class_name+"? Все его участники, заявки и приглашение будут удалены. Это действие нельзя отменить."))return;
   const {error}=await db.rpc("admin_delete_class",{p_group_id:group.id});
   if(error)alert(error.message);else await loadAdminClasses();
  };
  card.append(del);host.append(card);
 });
}
document.querySelector("#requestClassCreationForm").onsubmit=async e=>{e.preventDefault();const name=document.querySelector("#requestClassCreationName").value.trim();const msg=document.querySelector("#requestClassCreationMessage");if(!navigator.onLine){msg.textContent="Для отправки заявки нужен интернет.";return;}msg.textContent="Отправляю заявку…";const {error}=await db.rpc("request_class_creation",{p_class_name:name});if(error){msg.textContent="Не удалось отправить заявку: "+error.message;return;}document.querySelector("#requestClassCreationName").value="";msg.textContent="Заявка отправлена главному администратору. Класс появится после одобрения.";};

document.querySelector("#adminCreateClassForm").onsubmit=async e=>{
 e.preventDefault();
 const name=document.querySelector("#adminNewClassName").value.trim();
 const status=document.querySelector("#adminClassMessage");status.textContent="Создаю класс…";
 const {data,error}=await db.rpc("admin_create_class",{p_class_name:name});
 if(error){status.textContent="Не удалось создать класс: "+error.message;return;}
 document.querySelector("#adminNewClassName").value="";
 status.textContent="Класс создан. Теперь можно создать для него приглашение.";
 await loadAdminClasses();
};

function subscribeOwnerRequests(groupId){
 if(classRequestsChannel){db.removeChannel(classRequestsChannel);classRequestsChannel=null;}
 classRequestsChannel=db.channel("owner-requests-"+groupId)
  .on("postgres_changes",{event:"INSERT",schema:"public",table:"class_join_requests",filter:"group_id=eq."+groupId},payload=>{
   const item=payload.new||{};
   showClassRequestNotice(item.display_name||"Новый участник");
   loadOwnerRequests();
  }).subscribe();
}
function showClassRequestNotice(name){
 const toast=document.querySelector("#classNotificationToast");
 if(toast){toast.textContent="Новая заявка в класс: "+name;toast.hidden=false;clearTimeout(showClassRequestNotice.timer);showClassRequestNotice.timer=setTimeout(()=>toast.hidden=true,9000);}
 if("Notification" in window&&Notification.permission==="granted"){
  try{new Notification("Новая заявка в класс "+(userProfile?.class_name||""),{body:name+" хочет присоединиться к расписанию."});}catch{}
 }
}
document.querySelector("#enableClassNotifications").onclick=async()=>{
 const status=document.querySelector("#classNotificationStatus");
 if(!("Notification" in window)){status.textContent="Уведомления браузера здесь не поддерживаются. Оповещения внутри приложения будут работать.";return;}
 try{const permission=await Notification.requestPermission();status.textContent=permission==="granted"?"Уведомления включены для открытого приложения.":"Разрешение не предоставлено.";}
 catch{status.textContent="Не удалось запросить разрешение браузера.";}
};
async function loadOwnerRequests(){
 const host=document.querySelector("#classJoinRequests");
 const {data,error}=await db.from("class_join_requests").select("id,display_name,created_at,status").eq("status","pending").order("created_at");
 if(error){host.textContent="Не удалось загрузить заявки: "+error.message;return;}
 host.innerHTML="";
 if(!data?.length){host.innerHTML='<div class="empty">Новых заявок пока нет.</div>';return;}
 data.forEach(item=>{
  const card=document.createElement("article");card.className="request-card";
  const name=document.createElement("strong");name.textContent=item.display_name||"Участник";
  const date=document.createElement("small");date.textContent=new Date(item.created_at).toLocaleString("ru-RU",{day:"numeric",month:"short",hour:"2-digit",minute:"2-digit"});
  const actions=document.createElement("div");actions.className="request-actions";
  const approve=document.createElement("button");approve.className="primary-btn";approve.type="button";approve.textContent="Одобрить";
  approve.onclick=()=>reviewJoinRequest(item.id,true,approve);
  const reject=document.createElement("button");reject.className="ghost";reject.type="button";reject.textContent="Отклонить";
  reject.onclick=()=>reviewJoinRequest(item.id,false,reject);
  actions.append(approve,reject);card.append(name,date,actions);host.append(card);
 });
}
async function reviewJoinRequest(id,approve,button){
 button.disabled=true;
 const {data,error}=await db.rpc("review_class_join_request",{p_request_id:id,p_approve:approve});
 button.disabled=false;
 if(error){document.querySelector("#ownerClassMessage").textContent="Ошибка: "+error.message;return;}
 document.querySelector("#ownerClassMessage").textContent=approve?"Заявка одобрена. Участник получил доступ к классу.":"Заявка отклонена.";
 await loadOwnerRequests();
}
document.querySelector("#generateJoinCode").onclick=async()=>{
 const button=document.querySelector("#generateJoinCode");if(!window.confirm("Создать новый код? Предыдущая пригласительная ссылка перестанет работать."))return;button.disabled=true;button.textContent="Создаю…";
 const {data,error}=await db.rpc("rotate_my_class_join_code");button.disabled=false;button.textContent="Создать новый код";
 if(error){document.querySelector("#ownerClassMessage").textContent="Не удалось создать код: "+error.message;return;}
 document.querySelector("#ownerJoinCode").textContent=data;
 const inviteUrl=new URL(window.location.href);inviteUrl.searchParams.set("join",data);
 document.querySelector("#ownerInviteLink").value=inviteUrl.toString();
 document.querySelector("#ownerInviteRow").hidden=false;
 saveStore("calendarOwnerInvite_"+currentUser.id,{code:data,link:inviteUrl.toString()});
 button.textContent="Сменить код";
 document.querySelector("#ownerClassMessage").textContent="Код и пригласительная ссылка сохранены на этом устройстве. Отправь ссылку одноклассникам.";
};
document.querySelector("#copyOwnerInvite").onclick=async()=>{const field=document.querySelector("#ownerInviteLink");try{await navigator.clipboard.writeText(field.value);document.querySelector("#ownerClassMessage").textContent="Пригласительная ссылка скопирована.";}catch{field.focus();field.select();document.querySelector("#ownerClassMessage").textContent="Выдели ссылку и скопируй её вручную.";}};
const incomingInvite=new URL(window.location.href).searchParams.get("join");
if(incomingInvite){document.querySelector("#setupJoinCode").value=incomingInvite;document.querySelector("#joinClassCode").value=incomingInvite;}
document.querySelector("#joinClassForm").onsubmit=async e=>{
 e.preventDefault();const code=document.querySelector("#joinClassCode").value.trim(),msg=document.querySelector("#joinClassMessage");
 msg.textContent="Отправляю заявку…";
 const {data,error}=await db.rpc("request_to_join_class",{p_code:code});
 if(error){msg.textContent=error.message;return;}
 msg.textContent=data==="already_member"?"Ты уже состоишь в этой группе.":"Заявка отправлена. Дождись решения владельца.";
 document.querySelector("#joinClassForm").reset();
};

async function ensurePersonalSchedule(profile){if(!currentUser||profile?.schedule_mode!=="personal"||profile.class_name?.trim()!=="10А"||profile.schedule_template_copied_at)return profile;const existing=await db.from("user_schedule_entries").select("id").limit(1);if(existing.error)throw existing.error;if(existing.data?.length){const marked=await db.from("user_profiles").update({schedule_template_copied_at:new Date().toISOString()}).eq("user_id",currentUser.id).select().single();if(marked.error)throw marked.error;return marked.data;}const source=await db.from("schedule_entries").select("lesson_date,lesson_number,subject,room,start_time,end_time,status,note").eq("class_name","10А").order("lesson_date").order("lesson_number");if(source.error)throw source.error;if(!source.data?.length)throw new Error("Общий шаблон расписания 10А пока пуст.");const copied=await db.from("user_schedule_entries").insert(source.data);if(copied.error)throw copied.error;const marked=await db.from("user_profiles").update({schedule_template_copied_at:new Date().toISOString()}).eq("user_id",currentUser.id).select().single();if(marked.error)throw marked.error;return marked.data;}
async function enterApp(user,profile){currentUser=user;applyTheme(readStore(scopedKey("calendarTheme"),"dark"));applyAppearance(readAppearance());if(user&&profile)saveStore("profileCache_"+user.id,profile);try{profile=await ensurePersonalSchedule(profile);}catch(error){console.error(error);document.querySelector("#setupMessage").textContent="Не удалось подготовить личную копию расписания: "+error.message;}userProfile=profile;localEvents=readStore(scopedKey("schoolCalendarEvents"),[]);notes=readStore(scopedKey("schoolCalendarNotes"),[]);document.querySelector("#authGate").hidden=true;document.querySelector("#setupGate").hidden=true;document.querySelector("#appShell").hidden=false;document.querySelector("#accountLabel").textContent=user?(profile.display_name||user.email)+" · "+(profile.class_name==="10А"?"10А · личная версия":profile.class_name):"Гостевой режим · 10А";document.querySelector("#profileOpen").textContent="⚙ "+(user?(profile.display_name||"Профиль"):"Гость");const personal=!!user&&profile?.schedule_mode==="personal";document.querySelector("h1 span").textContent=personal?profile.class_name:"10А";document.title="Календарь · "+(personal?profile.class_name:"10А");document.querySelector("#addLessonOpen").hidden=!personal;document.querySelector(".bell-panel").hidden=false;document.querySelector("#lessonForm").hidden=true;renderDays();updateOfflineUi();await loadSchedule();await loadCloudEvents();renderNotes();await loadClassAccess();setupExtraTabs();activateTab(readStore(scopedKey("calendarStartTab"),"home"));}
function showSetup(user){currentUser=user;document.querySelector("#authGate").hidden=true;document.querySelector("#setupGate").hidden=false;document.querySelector("#appShell").hidden=true;document.querySelector("#profileName").value=user.user_metadata?.display_name||"";}
async function authAction(mode){const email=document.querySelector("#authEmail").value.trim(),password=document.querySelector("#authPassword").value,msg=document.querySelector("#authMessage");if(!email||password.length<8){msg.textContent="Укажи почту и пароль не короче 8 символов.";return;}msg.textContent="Подождите…";const r=mode==="signup"?await db.auth.signUp({email,password,options:{emailRedirectTo:"https://avaangaard.github.io/My-first-project/"}}):await db.auth.signInWithPassword({email,password});if(r.error){msg.textContent=r.error.message;return;}if(mode==="signup"&&!r.data.session){msg.textContent="Проверь почту и подтверди регистрацию, затем войди.";return;}const u=r.data.user;if(!u){msg.textContent="Не удалось получить аккаунт.";return;}const allowed=await checkMyAppAccess();if(allowed===false){await db.auth.signOut();msg.textContent="Доступ к приложению отключён создателем. Обратись к владельцу приложения.";return;}if(allowed===null){msg.textContent="Не удалось проверить доступ. Попробуй ещё раз.";return;}try{const p=await getProfile(u);if(p)await enterApp(u,p);else showSetup(u);}catch(e){msg.textContent=e.message;}}
document.querySelector("#signInBtn").onclick=()=>authAction("signin");document.querySelector("#signUpBtn").onclick=()=>authAction("signup");

document.querySelector("#setupForm").onsubmit=async e=>{
 e.preventDefault();
 const p={user_id:currentUser.id,display_name:document.querySelector("#profileName").value.trim(),class_name:document.querySelector("#profileClass").value.trim(),schedule_mode:document.querySelector("#scheduleMode").value};
 const {data,error}=await db.from("user_profiles").upsert(p).select().single();
 if(error){document.querySelector("#setupMessage").textContent=error.message;return;}
 const code=document.querySelector("#setupJoinCode").value.trim();
 if(code){
  const joined=await db.rpc("request_to_join_class",{p_code:code});
  if(joined.error){document.querySelector("#setupMessage").textContent="Профиль сохранён, но заявку отправить не удалось: "+joined.error.message;await enterApp(currentUser,data);return;}
  document.querySelector("#setupMessage").textContent="Профиль создан. Заявка владельцу отправлена.";
 }else if(data.class_name!=="10А"){
  document.querySelector("#setupMessage").textContent="Профиль сохранён. Чтобы вступить в класс "+data.class_name+", попроси у главного администратора приглашение.";
 }
 await enterApp(currentUser,data);
};
function setupWeeklyStatsDisclosure(){
 const details=document.querySelector("#weeklyStatsDetails");if(!details)return;
 const key=()=>scopedKey("weeklyStatsExpanded");
 details.open=readStore(key(),false)===true;
 details.addEventListener("toggle",()=>saveStore(key(),details.open));
}
function openProfileSettings(){const panel=document.querySelector("#profileSettings");panel.hidden=false;document.querySelector("#settingsDisplayName").value=userProfile?.display_name||"";document.querySelector("#settingsEmail").value=currentUser?.email||"Гостевой режим";document.querySelector("#settingsClass").value=userProfile?.class_name||"10А";const base=new URL(window.location.href);base.search="";base.hash="";document.querySelector("#appShareLink").value=base.toString();document.querySelector("#profileSettingsMessage").textContent=navigator.onLine?"Здесь можно изменить данные профиля и управлять аккаунтом.":"Офлайн: профиль доступен только для просмотра.";document.querySelector("#saveProfileSettings").disabled=!currentUser||!navigator.onLine;}
function populateInterfaceSettings(){const appearance=readAppearance();const set=(id,value)=>{const el=document.querySelector("#"+id);if(el)el.value=value;};const check=(id,value)=>{const el=document.querySelector("#"+id);if(el)el.checked=!!value;};set("settingsTheme",readStore(scopedKey("calendarTheme"),"dark"));set("settingsAccent",appearance.accent||"violet");set("settingsTextSize",appearance.textSize||"normal");set("settingsCorners",appearance.corners||"round");set("settingsBackground",appearance.background||"glow");set("settingsNavStyle",appearance.navStyle||"pill");set("settingsStartTab",readStore(scopedKey("calendarStartTab"),"schedule"));check("settingsCompact",appearance.compact);check("settingsShowClock",appearance.showClock!==false);check("settingsShowNextLesson",appearance.showNextLesson!==false);check("settingsReduceMotion",appearance.reduceMotion);const save=document.querySelector("#saveInterfaceSettings");if(save)save.disabled=!navigator.onLine;const msg=document.querySelector("#interfaceSettingsMessage");if(msg)msg.textContent=navigator.onLine?"Оформление и расположение вкладок сохраняются отдельно для этого аккаунта.":"Офлайн: изменения оформления будут сохранены на этом устройстве.";}

function closeProfileSettings(){document.querySelector("#profileSettings").hidden=true;}
document.querySelector("#profileOpen").onclick=openProfileSettings;document.querySelector("#accountButton").onclick=openProfileSettings;document.querySelector("#profileClose").onclick=closeProfileSettings;
document.querySelector("#profileSettings").addEventListener("click",e=>{if(e.target.id==="profileSettings")closeProfileSettings();});
document.querySelector("#profileSettingsForm").onsubmit=async e=>{e.preventDefault();const msg=document.querySelector("#profileSettingsMessage");if(!currentUser||!navigator.onLine){msg.textContent="Для сохранения профиля подключись к интернету.";return;}const display_name=document.querySelector("#settingsDisplayName").value.trim();if(!display_name){msg.textContent="Укажи имя или ник.";return;}const button=document.querySelector("#saveProfileSettings");button.disabled=true;msg.textContent="Сохраняю…";const {data,error}=await db.from("user_profiles").update({display_name}).eq("user_id",currentUser.id).select().single();button.disabled=false;if(error){msg.textContent="Не удалось сохранить: "+error.message;return;}userProfile=data;saveStore("profileCache_"+currentUser.id,data);document.querySelector("#accountLabel").textContent=(data.display_name||currentUser.email)+" · "+data.class_name;document.querySelector("#profileOpen").textContent="⚙ "+(data.display_name||"Профиль");renderProfileSummary();msg.textContent="Профиль сохранён.";};
document.querySelector("#interfaceSettingsForm").onsubmit=e=>{e.preventDefault();applyTheme(document.querySelector("#settingsTheme").value);saveAppearance();const msg=document.querySelector("#interfaceSettingsMessage");if(msg)msg.textContent="Настройки интерфейса сохранены.";};
document.querySelector("#copyAppLink").onclick=async()=>{const field=document.querySelector("#appShareLink");try{await navigator.clipboard.writeText(field.value);document.querySelector("#profileSettingsMessage").textContent="Ссылка на приложение скопирована.";}catch{field.focus();field.select();document.querySelector("#profileSettingsMessage").textContent="Скопируй выделенную ссылку вручную.";}};

document.querySelector("#settingsSignOut").onclick=async()=>{if(currentUser)await db.auth.signOut();currentUser=null;userProfile=null;closeProfileSettings();document.querySelector("#appShell").hidden=true;document.querySelector("#setupGate").hidden=true;document.querySelector("#authGate").hidden=false;};
db.auth.onAuthStateChange((event)=>{if(event==="SIGNED_OUT"){currentUser=null;userProfile=null;}});
async function boot(){
 const {data,error}=await db.auth.getSession();
 if(error){document.querySelector("#authMessage").textContent="Не удалось восстановить сессию. Проверь подключение и обнови страницу.";return;}
 const session=data?.session;
 if(!session?.user){document.querySelector("#authGate").hidden=false;document.querySelector("#setupGate").hidden=true;document.querySelector("#appShell").hidden=true;return;}
 if(session?.user){const allowed=await checkMyAppAccess();if(allowed===false){await lockOutBlockedUser();return;}if(allowed===null){document.querySelector("#authMessage").textContent="Не удалось проверить доступ к приложению. Подключись к интернету и перезагрузи страницу.";return;}try{const p=await getProfile(session.user);if(p)await enterApp(session.user,p);else showSetup(session.user);}catch(e){const cached=readStore("profileCache_"+session.user.id,null);if(cached)await enterApp(session.user,cached);else document.querySelector("#authMessage").textContent="Нет соединения. Для первого входа на этом устройстве нужен интернет.";}}}

tick();setInterval(tick,1000);setInterval(renderLessons,30000);setInterval(async()=>{if(currentUser){const allowed=await checkMyAppAccess();if(allowed===false)await lockOutBlockedUser();}},30000);window.addEventListener("online",()=>{updateOfflineUi();if(!document.querySelector("#appShell").hidden){loadSchedule();loadCloudEvents();loadClassAccess();}});window.addEventListener("offline",()=>{updateOfflineUi();loadSchedule();loadCloudEvents();});renderDays();renderBells();renderCalendar();renderSelectedEvents();renderNotes();setupExtraTabs();setupWeeklyStatsDisclosure();scheduleSmartNotifications();boot();
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").then(()=>scheduleNotifications()).catch(console.warn));