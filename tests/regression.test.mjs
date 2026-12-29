import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const app = read("../app.js"), settings = read("../interface-settings.js"), optimization = read("../optimization.js"), homework = read("../homework.js"), html = read("../index.html"), sw = read("../sw.js"), migration = read("../supabase/migrations/20261225080000_premium_class_features_and_rls_hardening.sql");
test("Supabase session is explicitly persisted and refreshed", () => {
 assert.match(app,/persistSession\s*:\s*true/); assert.match(app,/autoRefreshToken\s*:\s*true/); assert.match(app,/storage\s*:\s*window\.localStorage/); assert.match(app,/getSession\(\)/); assert.match(app,/if\(!session\?\.user\)/); assert.doesNotMatch(app,/localStorage\.setItem\([^\n]*(?:password|authPassword)/i);
});
test("secondary-tab handlers are registered once", () => { assert.match(app,/let extraTabsHandlersBound\s*=\s*false/); assert.match(app,/if\(!extraTabsHandlersBound\)\s*\{/); assert.match(app,/extraTabsHandlersBound\s*=\s*true/); });
test("interface settings cannot be hidden", () => { assert.match(settings,/filter\(id\s*=>\s*id\s*!==\s*"interfaceSettings"\)/); assert.match(settings,/button\.dataset\.tab\s*!==\s*"interfaceSettings"/); assert.match(settings,/checkbox\.disabled\s*=\s*id\s*===\s*"interfaceSettings"/); });
test("optimization refresh targets the actual history view button", () => { assert.match(optimization,/refreshHistoryExtra/); assert.match(html,/id="refreshHistoryExtra"/); });
test("every declared tab view exists and HTML ids are unique", () => { const defs=app.match(/const extraTabGroups=\[([\s\S]*?)\n\];/)?.[1]||""; const tabs=[...defs.matchAll(/\["([A-Za-z]+)","[^"]*","[^"]*"\]/g)].map(m=>m[1]); for(const tab of tabs)assert.match(html,new RegExp('id="'+tab+'View"')); assert.match(html,/id="controlCenterView"/); const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]); const duplicates=ids.filter((id,index)=>ids.indexOf(id)!==index); assert.deepEqual([...new Set(duplicates)],[]); });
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
test("service worker cache version is advanced", () => { assert.match(sw,/school-schedule-calendar-v33/); for(const asset of ["app.js","interface-settings.js","optimization.js","homework.js","premium.css"])assert.ok(sw.includes(asset)); });
test("auth screen does not promise a non-existent guest mode", () => { assert.doesNotMatch(html,/Можно продолжить как гость/); });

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
 assert.match(app,/\["school2","✦","Учебный центр"\]/);
 assert.match(app,/schoolhub:notes-synced/);
 assert.match(sw,/school-schedule-calendar-v33/);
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

test("global search and calendar export are available", () => {
 const html=read("../index.html"), app=read("../app.js"), css=read("../premium.css");
 assert.match(html,/id="globalSearchInput"/); assert.match(html,/id="exportCalendarIcs"/);
 assert.match(app,/function runGlobalSearch/); assert.match(app,/function exportCalendarIcs/);
 assert.match(css,/global-search-panel/);
});
test("recurring personal calendar events are supported", () => {
 const html=read("../index.html"), app=read("../app.js");
 assert.match(html,/id="eventRecurrence"/); assert.match(app,/isRecurringOnDate/);
 assert.match(app,/recurrence:item.recurrence/);
});

test("personal calendar events can be moved by drag and drop", () => {
 const app=read("../app.js"), css=read("../premium.css");
 assert.match(app,/function moveCalendarEvent/); assert.match(app,/dataTransfer\?\.setData/);
 assert.match(app,/addEventListener\("drop"/); assert.match(css,/calendar-cell\.drag-over/);
});

test("secondary navigation is grouped by purpose", () => {
 const app=read("../app.js"), css=read("../premium.css");
 assert.match(app,/title:"Учёба"/);
 assert.match(app,/title:"Общение"/);
 assert.match(app,/title:"Личное"/);
 assert.match(app,/title:"Администрирование"/);
 assert.match(app,/extra-tab-group-items/);
 assert.match(css,/\.extra-tab-group-head/);
 assert.match(css,/\.extra-tab-group-items/);
});
