import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const read = path => readFileSync(new URL(path, import.meta.url), "utf8");
const app = read("../app.js"), settings = read("../interface-settings.js"), optimization = read("../optimization.js"), html = read("../index.html"), sw = read("../sw.js");
test("Supabase session is explicitly persisted and refreshed", () => {
 assert.match(app,/persistSession\s*:\s*true/); assert.match(app,/autoRefreshToken\s*:\s*true/); assert.match(app,/storage\s*:\s*window\.localStorage/); assert.match(app,/getSession\(\)/); assert.match(app,/if\(!session\?\.user\)/); assert.doesNotMatch(app,/localStorage\.setItem\([^\n]*(?:password|authPassword)/i);
});
test("secondary-tab handlers are registered once", () => { assert.match(app,/let extraTabsHandlersBound\s*=\s*false/); assert.match(app,/if\(!extraTabsHandlersBound\)\s*\{/); assert.match(app,/extraTabsHandlersBound\s*=\s*true/); });
test("interface settings cannot be hidden", () => { assert.match(settings,/filter\(id\s*=>\s*id\s*!==\s*"interfaceSettings"\)/); assert.match(settings,/button\.dataset\.tab\s*!==\s*"interfaceSettings"/); assert.match(settings,/checkbox\.disabled\s*=\s*id\s*===\s*"interfaceSettings"/); });
test("optimization refresh targets the actual history view button", () => { assert.match(optimization,/refreshHistoryExtra/); assert.match(html,/id="refreshHistoryExtra"/); });
test("every declared tab view exists and HTML ids are unique", () => { const defs=app.match(/const extraTabDefs=\[([\s\S]*?)\];/)?.[1]||""; const tabs=[...defs.matchAll(/\["([A-Za-z]+)","[^"]*","[^"]*"\]/g)].map(m=>m[1]); for(const tab of tabs)assert.match(html,new RegExp('id="'+tab+'View"')); assert.match(html,/id="controlCenterView"/); const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]); const duplicates=ids.filter((id,index)=>ids.indexOf(id)!==index); assert.deepEqual([...new Set(duplicates)],[]); });
test("service worker cache version is advanced", () => { assert.match(sw,/school-schedule-calendar-v30/); for(const asset of ["app.js","interface-settings.js","optimization.js"])assert.ok(sw.includes(asset)); });
test("auth screen does not promise a non-existent guest mode", () => { assert.doesNotMatch(html,/Можно продолжить как гость/); });
