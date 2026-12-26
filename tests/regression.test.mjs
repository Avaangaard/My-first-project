import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const app = read("../app.js"), settings = read("../interface-settings.js"), optimization = read("../optimization.js"), homework = read("../homework.js"), html = read("../index.html"), sw = read("../sw.js"), migration = read("../supabase/migrations/20261225080000_premium_class_features_and_rls_hardening.sql"), securityMigration = read("../supabase/migrations/20261226070000_security_single_class_access_guardrails.sql"), securityAlertsMigration = read("../supabase/migrations/20261226071000_security_alert_notifications.sql");
test("Supabase session is explicitly persisted and refreshed", () => {
 assert.match(app,/persistSession\s*:\s*true/); assert.match(app,/autoRefreshToken\s*:\s*true/); assert.match(app,/storage\s*:\s*window\.localStorage/); assert.match(app,/getSession\(\)/); assert.match(app,/if\(!session\?\.user\)/); assert.doesNotMatch(app,/localStorage\.setItem\([^\n]*(?:password|authPassword)/i);
});
test("secondary-tab handlers are registered once", () => { assert.match(app,/let extraTabsHandlersBound\s*=\s*false/); assert.match(app,/if\(!extraTabsHandlersBound\)\s*\{/); assert.match(app,/extraTabsHandlersBound\s*=\s*true/); });
test("interface settings cannot be hidden", () => { assert.match(settings,/filter\(id\s*=>\s*id\s*!==\s*"interfaceSettings"\)/); assert.match(settings,/button\.dataset\.tab\s*!==\s*"interfaceSettings"/); assert.match(settings,/checkbox\.disabled\s*=\s*id\s*===\s*"interfaceSettings"/); });
test("optimization refresh targets the actual history view button", () => { assert.match(optimization,/refreshHistoryExtra/); assert.match(html,/id="refreshHistoryExtra"/); });
test("every declared tab view exists and HTML ids are unique", () => { const defs=app.match(/const extraTabDefs=\[([\s\S]*?)\];/)?.[1]||""; const tabs=[...defs.matchAll(/\["([A-Za-z]+)","[^"]*","[^"]*"\]/g)].map(m=>m[1]); for(const tab of tabs)assert.match(html,new RegExp('id="'+tab+'View"')); assert.match(html,/id="controlCenterView"/); const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]); const duplicates=ids.filter((id,index)=>ids.indexOf(id)!==index); assert.deepEqual([...new Set(duplicates)],[]); });
test("dashboard and homework views are wired", () => {
 assert.match(html,/id="dashboardView"/); assert.match(html,/id="homeworkView"/);
 assert.match(app,/"homework","✎","Домашние задания"/); assert.match(app,/window\.loadClassHomework/);
 assert.match(homework,/class_homework_completions/); assert.match(homework,/created_by: currentUser\.id/);
});
test("chat replies and reactions use class-scoped records", () => {
 assert.match(app,/reply_to_id:chatReplyTarget\?\.id/); assert.match(app,/class_message_reactions/);
 assert.match(html,/id="chatReplyPreview"/);
});
test("RLS hardening removes the broad permissive policy", () => {
 assert.match(migration,/drop policy if exists app_access_required/);
 assert.match(migration,/create policy "Users manage their own calendar events"/);
 assert.match(migration,/create policy "Class members read homework"/);
});
test("service worker cache version is advanced", () => { assert.match(sw,/school-schedule-calendar-v34/); for(const asset of ["app.js","interface-settings.js","optimization.js","homework.js","premium.css"])assert.ok(sw.includes(asset)); });
test("auth screen does not promise a non-existent guest mode", () => { assert.doesNotMatch(html,/Можно продолжить как гость/); });
test("offline state is announced accessibly and PWA cache is refreshed", () => {
 assert.match(html,/id="networkStatusBanner"[^>]*role="status"[^>]*aria-live="polite"/);
 assert.match(app,/addEventListener\("online",updateOfflineUi\)/);
 assert.match(app,/addEventListener\("offline",updateOfflineUi\)/);
 assert.match(app,/banner\.hidden=online/);
 assert.match(sw,/school-schedule-calendar-v34/);
});
test("native iOS app supports named classmates, month calendar refresh and live chat refresh", () => {
 const nativeView=read("../ios/SchoolHub/Views/ContentView.swift");
 const nativeModel=read("../ios/SchoolHub/Services/AppModel.swift");
 const nativeService=read("../ios/SchoolHub/Services/SupabaseService.swift");
 assert.match(nativeView,/m\.memberNames\[msg\.sender_id\]/);
 assert.match(nativeView,/Task\.sleep\(for:\.seconds\(12\)\)/);
 assert.match(nativeModel,/refreshCalendar\(around date:Date\)/);
 assert.match(nativeService,/func profiles\(userIDs:\[UUID\]\)/);
});


test("School Hub 2.0 adds private learning data and safe chat media", () => {
 const migration = read("../supabase/migrations/20261224232200_school_hub_2_0_personal_learning_and_class_media.sql");
 const module = read("../school-hub-2.js");
 assert.match(migration,/personal_grade_entries/);
 assert.match(migration,/personal_study_sessions/);
 assert.match(migration,/personal_notes/);
 assert.match(migration,/class_polls/);
 assert.match(migration,/class_message_attachments/);
 assert.match(migration,/enable row level security/);
 assert.match(migration,/private\.can_access_class/);
 assert.match(module,/persist|syncQueue/);
 assert.match(module,/createSignedUrl/);
 assert.match(module,/MediaRecorder/);
});
test("School Hub 2.0 is wired into navigation and accessible UI", () => {
 const html = read("../index.html");
 const app = read("../app.js");
 const sw = read("../sw.js");
 assert.match(html,/id="school2View"/);
 assert.match(html,/id="sh20GradeForm"/);
 assert.match(html,/id="sh20PollForm"/);
 assert.match(html,/id="sh20VoiceRecord"/);
 assert.match(app,/\["school2","✦","School Hub 2\.0"\]/);
 assert.match(app,/schoolhub:notes-synced/);
 assert.match(sw,/school-schedule-calendar-v34/);
 assert.match(sw,/school-hub-2\.js/);
});

test("School Hub 2.0 keeps personal data scoped when the signed-in account changes", () => {
 const module = read("../school-hub-2.js");
 assert.match(module,/onAuthStateChange/);
 assert.match(module,/nextUser\?\.id===user\?\.id/);
 assert.match(module,/if\(!user\) return/);
 assert.match(module,/setSchoolNotes/);
});

test("Offline note loading still hydrates the account-scoped notes view", () => {
 const module = read("../school-hub-2.js");
 assert.match(module,/if\(!navigator\.onLine\)\{window\.setSchoolNotes\?\.\(notes\)/);
 assert.match(module,/schoolCalendarNotes_.*user\.id/);
});

test("One account can join or create only one class and gets member-level access", () => {
 assert.match(securityMigration,/class_members_one_class_per_user_idx/);
 assert.match(securityMigration,/class_creation_requests_one_pending_per_user_idx/);
 assert.match(securityMigration,/second_class_join_attempt/);
 assert.match(securityMigration,/class_creation_limit_attempt/);
 assert.match(securityMigration,/member_role\) values\(v_group_id,v_user_id,'member'\)/);
 assert.match(securityMigration,/private\.is_platform_creator\(\)/);
 assert.match(app,/already_in_class/);
 assert.match(app,/already_has_class/);
 assert.match(html,/одну заявку на создание класса/);
});
test("Security center warns owner and supports reversible timed suspensions", () => {
 assert.match(securityMigration,/platform_security_events/);
 assert.match(securityMigration,/admin_list_security_events/);
 assert.match(securityMigration,/admin_suspend_user/);
 assert.match(securityMigration,/admin_lift_user_suspension/);
 assert.match(securityMigration,/blocked_until/);
 assert.match(securityMigration,/school_hub_active_account_guard/);
 assert.match(securityAlertsMigration,/Предупреждение безопасности/);
 assert.match(html,/id="securityEventsList"/);
 assert.match(app,/admin_list_security_events/);
 assert.match(app,/admin_suspend_user/);
 assert.match(app,/admin_lift_user_suspension/);
});

test("native owner center uses server-guarded class and role administration RPCs", () => {
 const nativeView=read("../ios/SchoolHub/Views/ContentView.swift");
 const nativeModel=read("../ios/SchoolHub/Services/AppModel.swift");
 const nativeService=read("../ios/SchoolHub/Services/SupabaseService.swift");
 assert.match(nativeView,/Управление классами/);
 assert.match(nativeView,/Заявки на создание классов/);
 assert.match(nativeView,/Роли пользователей/);
 assert.match(nativeModel,/func reviewJoin\(_ id:Int64,approve:Bool\)/);
 assert.match(nativeService,/admin_list_classes/);
 assert.match(nativeService,/admin_set_platform_role/);
});

test("schedule widget deep link opens the native schedule tab", () => {
 const nativeView=read("../ios/SchoolHub/Views/ContentView.swift");
 assert.match(nativeView,/TabView\(selection:\$selectedTab\)/);
 assert.match(nativeView,/url\.scheme=="schoolhub" && url\.host=="schedule"/);
 assert.match(nativeView,/selectedTab=0/);
});
