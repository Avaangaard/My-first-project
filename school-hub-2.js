(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const db = () => window.schoolSupabaseClient;
  let user = null, grades = [], sessions = [], notes = [], timer = null, remaining = 25 * 60;
  let recorder = null, recordingStream = null, recordingParts = [];
  let activeGroup = null, initialized = false, timerControlsBound = false, queue = [];
  const key = name => "schoolHub20_" + user?.id + "_" + name;
  const read = (name, fallback) => { try { return JSON.parse(localStorage.getItem(key(name)) || "null") ?? fallback; } catch { return fallback; } };
  const write = (name, value) => { try { localStorage.setItem(key(name), JSON.stringify(value)); } catch {} };
  const uid = () => crypto.randomUUID ? crypto.randomUUID() : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => { const r = Math.random() * 16 | 0; return (c === "x" ? r : (r & 3 | 8)).toString(16); });
  const status = (id, message) => { const node=$(id); if(node) node.textContent=message; };
  const node = (tag, cls, value) => { const el=document.createElement(tag); if(cls)el.className=cls; if(value!==undefined)el.textContent=value; return el; };
  const localNotesKey = () => "schoolCalendarNotes_" + user.id;

  async function getGroupId() {
    const picker=$("creatorChatPicker");
    if(picker?.value) return Number(picker.value);
    const {data,error}=await db().from("class_members").select("group_id").eq("user_id",user.id).limit(1).maybeSingle();
    if(error) throw error;
    return data?.group_id || null;
  }
  function queueOp(op) { queue.push(op); write("syncQueue",queue); status("sh20SyncStatus","Изменение сохранено на устройстве и ждёт синхронизации."); }
  async function flushQueue() {
    if(!navigator.onLine || !user || !queue.length) return;
    const pending=[...queue], failed=[];
    for(const op of pending) {
      let result;
      if(op.kind==="grade-upsert") result=await db().from("personal_grade_entries").upsert(op.row,{onConflict:"id"});
      else if(op.kind==="grade-delete") result=await db().from("personal_grade_entries").delete().eq("id",op.id).eq("user_id",user.id);
      else if(op.kind==="session-upsert") result=await db().from("personal_study_sessions").upsert(op.row,{onConflict:"id"});
      else if(op.kind==="note-upsert") result=await db().from("personal_notes").upsert(op.row,{onConflict:"id"});
      else if(op.kind==="note-sync") { const ids=op.rows.map(x=>x.id); if(op.rows.length) result=await db().from("personal_notes").upsert(op.rows,{onConflict:"id"}); if(!result?.error){let del=db().from("personal_notes").delete().eq("user_id",user.id);if(ids.length)del=del.not("id","in","("+ids.join(",")+")");result=await del;} }
      if(result?.error) failed.push(op);
    }
    queue=failed; write("syncQueue",queue);
    status("sh20SyncStatus",failed.length ? "Есть изменения без синхронизации. Повторим автоматически при подключении." : "Все изменения синхронизированы с облаком.");
  }
  async function loadLearningData() {
    if(!user) return;
    grades=read("grades",[]); sessions=read("sessions",[]); queue=read("syncQueue",[]);
    if(navigator.onLine) {
      const [g,s]=await Promise.all([
        db().from("personal_grade_entries").select("id,user_id,subject,grade,grade_date,note,created_at,updated_at").eq("user_id",user.id).order("grade_date",{ascending:false}).limit(300),
        db().from("personal_study_sessions").select("id,user_id,subject,duration_minutes,session_type,completed_at,created_at").eq("user_id",user.id).order("completed_at",{ascending:false}).limit(500)
      ]);
      if(!g.error) grades=mergeById(g.data||[],grades);
      if(!s.error) sessions=mergeById(s.data||[],sessions);
      write("grades",grades); write("sessions",sessions);
      await flushQueue();
    }
    renderGrades(); renderStudyStats(); renderAchievements();
  }
  function mergeById(remote, local) {
    const map=new Map((remote||[]).map(row=>[row.id,row]));
    (local||[]).forEach(row=>{if(!map.has(row.id))map.set(row.id,row);});
    return [...map.values()];
  }
  async function syncNotesFromCloud() {
    if(!user) return;
    const local=(()=>{try{return JSON.parse(localStorage.getItem(localNotesKey())||"[]");}catch{return [];}})();
    notes=Array.isArray(local)?local:[];
    if(!navigator.onLine){window.setSchoolNotes?.(notes);renderAchievements();return;}
    const {data,error}=await db().from("personal_notes").select("id,title,body,created_at").eq("user_id",user.id).order("updated_at",{ascending:false}).limit(500);
    if(error){window.setSchoolNotes?.(notes);renderAchievements();return;}
    const cloud=data||[];
    const cloudIds=new Set(cloud.map(x=>x.id));
    const localMapped=notes.map(n=>({...n,id:typeof n.id==="string"?n.id:uid(),created_at:n.created_at||n.created||new Date().toISOString()}));
    const merged=mergeById(cloud,localMapped);
    notes=merged.map(n=>({id:n.id,title:n.title,body:n.body,created:n.created_at||n.created}));
    try{localStorage.setItem(localNotesKey(),JSON.stringify(notes));}catch{}
    const missing=localMapped.filter(n=>!cloudIds.has(n.id));
    if(missing.length) await db().from("personal_notes").upsert(missing.map(n=>({id:n.id,user_id:user.id,title:n.title,body:n.body,created_at:n.created_at,updated_at:new Date().toISOString()})),{onConflict:"id"});
    window.setSchoolNotes?.(notes);
    window.dispatchEvent(new CustomEvent("schoolhub:notes-synced"));
  }
  window.syncSchoolNotes = async rows => {
    if(!user || !Array.isArray(rows)) return;
    const mapped=rows.map(n=>{n.id=typeof n.id==="string"?n.id:uid();return {...n,created_at:n.created_at||n.created||new Date().toISOString()};});
    notes=mapped.map(n=>({id:n.id,title:n.title,body:n.body,created:n.created_at}));
    renderAchievements();
    try{localStorage.setItem(localNotesKey(),JSON.stringify(mapped.map(n=>({id:n.id,title:n.title,body:n.body,created:n.created_at}))));}catch{}
    if(!navigator.onLine){queueOp({kind:"note-sync",rows:mapped.map(n=>({id:n.id,user_id:user.id,title:n.title,body:n.body,created_at:n.created_at,updated_at:new Date().toISOString()}))});return;}
    const payload=mapped.map(n=>({id:n.id,user_id:user.id,title:n.title,body:n.body,created_at:n.created_at,updated_at:new Date().toISOString()}));
    if(payload.length) await db().from("personal_notes").upsert(payload,{onConflict:"id"});
    const ids=payload.map(n=>n.id);
    let del=db().from("personal_notes").delete().eq("user_id",user.id);
    if(ids.length) del=del.not("id","in","("+ids.join(",")+")");
    await del;
  };
  function renderGrades() {
    const host=$("sh20Grades"); if(!host)return; host.replaceChildren();
    if(!grades.length){host.append(node("p","empty","Оценок пока нет. Добавь первую запись — она будет видна только в твоём аккаунте."));return;}
    grades.sort((a,b)=>(b.grade_date||"").localeCompare(a.grade_date||""));
    grades.forEach(g=>{
      const row=node("article","sh20-grade");
      const info=node("div","sh20-grade-info");
      info.append(node("strong","",g.subject),node("small","",new Date((g.grade_date||"")+"T12:00:00").toLocaleDateString("ru-RU")+(g.note?" · "+g.note:"")));
      row.append(info,node("b","sh20-grade-value",g.grade));
      const remove=node("button","ghost sh20-remove","Удалить"); remove.type="button";
      remove.addEventListener("click",async()=>{
        grades=grades.filter(x=>x.id!==g.id); write("grades",grades); renderGrades(); renderAchievements();
        if(navigator.onLine){const r=await db().from("personal_grade_entries").delete().eq("id",g.id).eq("user_id",user.id);if(r.error)queueOp({kind:"grade-delete",id:g.id});}
        else queueOp({kind:"grade-delete",id:g.id});
      });
      row.append(remove); host.append(row);
    });
  }
  async function addGrade(event) {
    event.preventDefault();
    const subject=$("sh20GradeSubject").value.trim(), grade=$("sh20GradeValue").value.trim(), date=$("sh20GradeDate").value, note=$("sh20GradeNote").value.trim();
    if(!subject||!grade||!date)return;
    const row={id:uid(),user_id:user.id,subject,grade,grade_date:date,note,created_at:new Date().toISOString(),updated_at:new Date().toISOString()};
    grades.unshift(row); write("grades",grades); renderGrades(); renderAchievements(); event.currentTarget.reset(); $("sh20GradeDate").value=new Date().toISOString().slice(0,10);
    if(navigator.onLine){const r=await db().from("personal_grade_entries").insert(row);if(r.error)queueOp({kind:"grade-upsert",row});else status("sh20SyncStatus","Личная запись сохранена в облаке.");}
    else queueOp({kind:"grade-upsert",row});
  }
  function renderStudyStats() {
    const total=sessions.filter(s=>s.session_type==="focus").reduce((n,s)=>n+Number(s.duration_minutes||0),0);
    if($("sh20StudyCount"))$("sh20StudyCount").textContent=String(sessions.filter(s=>s.session_type==="focus").length);
    if($("sh20WidgetLessons"))$("sh20WidgetLessons").textContent=$("dashboardStatLessons")?.textContent||"—";
    if($("sh20WidgetHomework"))$("sh20WidgetHomework").textContent=$("dashboardStatHomework")?.textContent||"—";
    if($("sh20StudyMinutes"))$("sh20StudyMinutes").textContent=String(total);
  }
  function renderAchievements() {
    const host=$("sh20Achievements"); if(!host)return; host.replaceChildren();
    const focus=sessions.filter(s=>s.session_type==="focus"), minutes=focus.reduce((n,s)=>n+Number(s.duration_minutes||0),0);
    const badges=[
      ["Первый шаг","Заверши первую учебную сессию",focus.length>=1],
      ["Ритм","Заверши 5 учебных сессий",focus.length>=5],
      ["Сосредоточенность","Набери 120 минут учёбы",minutes>=120],
      ["Системность","Добавь 5 личных оценок",grades.length>=5],
      ["Организация","Создай 5 заметок",notes.length>=5]
    ];
    badges.forEach(([title,desc,earned])=>{const card=node("article","sh20-achievement"+(earned?" earned":""));card.append(node("span","sh20-achievement-icon",earned?"✦":"◇"),node("div","",undefined));card.lastChild.append(node("strong","",title),node("small","",desc));card.append(node("b","sh20-achievement-state",earned?"Получено":"В процессе"));host.append(card);});
  }
  function drawTimer() { const m=String(Math.floor(remaining/60)).padStart(2,"0"),s=String(remaining%60).padStart(2,"0"); if($("sh20Timer"))$("sh20Timer").textContent=m+":"+s; }
  function setTimerMode(mode) { remaining=(mode==="short"?5:25)*60; write("timer",{remaining,mode,running:false}); drawTimer(); status("sh20TimerStatus",mode==="short"?"Короткий перерыв · 5 минут":"Фокус-сессия · 25 минут"); }
  function stopTimer(){if(timer){clearInterval(timer);timer=null;} }
  async function completeSession() {
    stopTimer(); const mode=read("timer",{mode:"focus"}).mode||"focus";
    if(mode==="short"){setTimerMode("focus");return;}
    const subject=$("sh20StudySubject").value.trim();
    const row={id:uid(),user_id:user.id,subject,duration_minutes:25,session_type:"focus",completed_at:new Date().toISOString(),created_at:new Date().toISOString()};
    sessions.unshift(row); write("sessions",sessions); renderStudyStats(); renderAchievements();
    if(navigator.onLine){const r=await db().from("personal_study_sessions").insert(row);if(r.error)queueOp({kind:"session-upsert",row});}
    else queueOp({kind:"session-upsert",row});
    status("sh20TimerStatus","Сессия завершена и записана в личную статистику."); setTimerMode("short");
  }
  function startTimer() {
    if(timer)return;
    const saved=read("timer",{remaining,mode:"focus"}); const endsAt=Date.now()+remaining*1000; saved.running=true; saved.endsAt=endsAt; write("timer",saved);
    timer=setInterval(()=>{remaining=Math.max(0,Math.ceil((endsAt-Date.now())/1000));drawTimer();write("timer",{remaining,mode:saved.mode,running:true,endsAt});if(remaining===0)completeSession();},1000);
    status("sh20TimerStatus","Таймер запущен. Оставшееся время сохраняется при перезагрузке страницы.");
  }
  function initTimer() {
    const saved=read("timer",null);
    if(saved&&Number.isFinite(saved.remaining)){remaining=Math.max(0,Math.min(150*60,saved.remaining));}
    if(saved?.running&&Number.isFinite(saved.endsAt)) remaining=Math.max(0,Math.ceil((saved.endsAt-Date.now())/1000));
    drawTimer();
    if(!timerControlsBound){
      $("sh20TimerStart")?.addEventListener("click",startTimer);
      $("sh20TimerPause")?.addEventListener("click",()=>{stopTimer();const s=read("timer",{mode:"focus"});write("timer",{remaining,mode:s.mode,running:false,endsAt:null});status("sh20TimerStatus","Таймер на паузе.");});
      $("sh20TimerReset")?.addEventListener("click",()=>{stopTimer();setTimerMode("focus");});
      $("sh20TimerBreak")?.addEventListener("click",()=>{stopTimer();setTimerMode("short");});
      timerControlsBound=true;
    }
    if(saved?.running&&remaining===0)completeSession();
    else if(saved?.running)startTimer();
  }
  function exportBackup() {
    const payload={format:"schoolhub-backup-v1",created_at:new Date().toISOString(),grades,sessions,notes:readLocalNotes(),preferences:{theme:localStorage.getItem("calendarTheme_"+user.id),appearance:localStorage.getItem("calendarAppearance_"+user.id),tabs:localStorage.getItem("schoolPlatformNav_"+user.id)}};
    const blob=new Blob([JSON.stringify(payload,null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob),a=node("a");a.href=url;a.download="school-hub-backup-"+new Date().toISOString().slice(0,10)+".json";a.click();URL.revokeObjectURL(url);
    status("sh20BackupStatus","Резервная копия подготовлена. Она не содержит пароль или токен входа.");
  }
  function readLocalNotes(){try{return JSON.parse(localStorage.getItem(localNotesKey())||"[]");}catch{return [];}}
  async function restoreBackup(file) {
    if(!file||file.size>2*1024*1024)throw new Error("Файл пустой или превышает 2 МБ.");
    const data=JSON.parse(await file.text());
    if(data.format!=="schoolhub-backup-v1"||!Array.isArray(data.grades)||!Array.isArray(data.sessions)||!Array.isArray(data.notes))throw new Error("Формат резервной копии не распознан.");
    const isUuid=value=>typeof value==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
    const validGrades=data.grades.filter(x=>x&&typeof x.subject==="string"&&typeof x.grade==="string"&&typeof x.grade_date==="string").slice(0,300).map(x=>({...x,id:isUuid(x.id)?x.id:uid(),user_id:user.id}));
    const validSessions=data.sessions.filter(x=>x&&Number.isInteger(Number(x.duration_minutes))&&Number(x.duration_minutes)>=1&&Number(x.duration_minutes)<=240).slice(0,500).map(x=>({...x,id:isUuid(x.id)?x.id:uid(),user_id:user.id}));
    grades=mergeById(grades,validGrades);sessions=mergeById(sessions,validSessions);write("grades",grades);write("sessions",sessions);
    const mergedNotes=mergeById(readLocalNotes(),data.notes.filter(x=>x&&typeof x.title==="string"&&typeof x.body==="string").slice(0,500).map(x=>({...x,id:isUuid(x.id)?x.id:uid()})));
    localStorage.setItem(localNotesKey(),JSON.stringify(mergedNotes));
    if(navigator.onLine){
      const [g,s]=await Promise.all([db().from("personal_grade_entries").upsert(validGrades,{onConflict:"id"}),db().from("personal_study_sessions").upsert(validSessions,{onConflict:"id"})]);
      if(g.error||s.error)throw new Error("Локальная копия восстановлена, но синхронизация части данных не завершилась.");
      await window.syncSchoolNotes?.(mergedNotes);
    } else { validGrades.forEach(row=>queueOp({kind:"grade-upsert",row}));validSessions.forEach(row=>queueOp({kind:"session-upsert",row})); }
    renderGrades();renderStudyStats();renderAchievements();window.dispatchEvent(new CustomEvent("schoolhub:notes-synced"));
    status("sh20BackupStatus","Данные восстановлены в текущий аккаунт. Существующие записи объединены, а не удалены.");
  }
  function applyAccessibility() {
    const prefs=read("accessibility",{large:false,contrast:false,motion:false});
    document.body.classList.toggle("sh20-large-text",!!prefs.large);
    document.body.classList.toggle("sh20-high-contrast",!!prefs.contrast);
    document.body.classList.toggle("reduce-motion",!!prefs.motion);
    if($("sh20LargeText"))$("sh20LargeText").checked=!!prefs.large;
    if($("sh20HighContrast"))$("sh20HighContrast").checked=!!prefs.contrast;
    if($("sh20ReduceMotion"))$("sh20ReduceMotion").checked=!!prefs.motion;
  }
  function saveAccessibility() {
    write("accessibility",{large:$("sh20LargeText").checked,contrast:$("sh20HighContrast").checked,motion:$("sh20ReduceMotion").checked});
    applyAccessibility();
  }
  async function loadPolls(groupId) {
    const host=$("sh20Polls");if(!host)return;host.replaceChildren();
    if(!groupId){host.append(node("p","empty","Опросы появятся после выбора класса."));return;}
    const {data:polls,error}=await db().from("class_polls").select("id,group_id,created_by,question,closes_at,created_at").eq("group_id",groupId).order("created_at",{ascending:false}).limit(30);
    if(error){host.append(node("p","empty","Не удалось загрузить опросы: "+error.message));return;}
    if(!polls?.length){host.append(node("p","empty","Опросов пока нет."));return;}
    for(const poll of polls){
      const [opts,votes]=await Promise.all([
        db().from("class_poll_options").select("id,label,sort_order").eq("poll_id",poll.id).order("sort_order"),
        db().from("class_poll_votes").select("option_id,user_id").eq("poll_id",poll.id)
      ]);
      const card=node("article","sh20-poll");card.append(node("h3","",poll.question));
      const voted=(votes.data||[]).some(v=>v.user_id===user.id);
      (opts.data||[]).forEach(option=>{
        const count=(votes.data||[]).filter(v=>v.option_id===option.id).length;
        const line=node("div","sh20-poll-option");
        line.append(node("span","",option.label),node("small","",String(count)));
        if(!voted&&(!poll.closes_at||new Date(poll.closes_at)>new Date())){
          const vote=node("button","ghost","Голосовать");vote.type="button";
          vote.addEventListener("click",async()=>{vote.disabled=true;const r=await db().from("class_poll_votes").insert({poll_id:poll.id,option_id:option.id,user_id:user.id});if(r.error)status("sh20ChatStatus","Голос не сохранён: "+r.error.message);await loadPolls(groupId);});
          line.append(vote);
        }
        card.append(line);
      });
      card.append(node("small","sh20-poll-meta",voted?"Твой голос учтён": "Голосование доступно участникам класса"));
      host.append(card);
    }
  }
  async function createPoll(event) {
    event.preventDefault(); const groupId=await getGroupId().catch(()=>null);
    if(!groupId){status("sh20ChatStatus","Сначала выбери класс в чате.");return;}
    const question=$("sh20PollQuestion").value.trim(),options=$("sh20PollOptions").value.split("\n").map(x=>x.trim()).filter(Boolean);
    if(!question||options.length<2||options.length>4){status("sh20ChatStatus","Укажи вопрос и от 2 до 4 вариантов ответа (каждый с новой строки).");return;}
    const created=await db().from("class_polls").insert({group_id:groupId,created_by:user.id,question}).select("id").single();
    if(created.error){status("sh20ChatStatus","Не удалось создать опрос: "+created.error.message);return;}
    const result=await db().from("class_poll_options").insert(options.map((label,i)=>({poll_id:created.data.id,label,sort_order:i})));
    if(result.error){status("sh20ChatStatus","Опрос создан, но варианты не сохранены: "+result.error.message);return;}
    event.currentTarget.reset();status("sh20ChatStatus","Опрос опубликован для участников класса.");await loadPolls(groupId);
  }
  async function loadAttachments(messageIds) {
    if(!messageIds?.length||!user)return;
    const {data,error}=await db().from("class_message_attachments").select("id,message_id,object_path,file_name,mime_type,size_bytes").in("message_id",messageIds);
    if(error)return;
    for(const file of data||[]){
      const card=document.querySelector('[data-message-id="'+String(file.message_id)+'"]');if(!card||card.querySelector('[data-attachment-id="'+file.id+'"]'))continue;
      const {data:signed}=await db().storage.from("class-chat-media").createSignedUrl(file.object_path,300);
      if(!signed?.signedUrl)continue;
      const wrap=node("div","sh20-attachment");wrap.dataset.attachmentId=String(file.id);
      if(file.mime_type.startsWith("audio/")){const audio=node("audio");audio.controls=true;audio.preload="none";audio.src=signed.signedUrl;wrap.append(audio);}
      const link=node("a","",file.file_name+" · "+Math.ceil(file.size_bytes/1024)+" КБ");link.href=signed.signedUrl;link.target="_blank";link.rel="noopener noreferrer";wrap.append(link);card.append(wrap);
    }
  }
  async function uploadChatFile(file) {
    if(!file||file.size>15728640){status("sh20ChatStatus","Размер файла должен быть не более 15 МБ.");return;}
    const allowed=/^(image\/(jpeg|png|webp)|application\/pdf|text\/plain|application\/msword|application\/vnd\.openxmlformats-officedocument\.wordprocessingml\.document|audio\/(webm|mp4|m4a|aac|ogg))$/i;
    if(!allowed.test(file.type)){status("sh20ChatStatus","Этот тип файла не поддерживается.");return;}
    const groupId=await getGroupId().catch(()=>null);if(!groupId){status("sh20ChatStatus","Нет активного класса для отправки файла.");return;}
    status("sh20ChatStatus","Загружаю файл…");
    const message=await db().from("class_messages").insert({group_id:groupId,sender_id:user.id,body:file.type.startsWith("audio/")?"Голосовое сообщение":"Файл: "+file.name}).select("id").single();
    if(message.error){status("sh20ChatStatus","Не удалось создать сообщение: "+message.error.message);return;}
    const safeName=file.name.replace(/[^a-zA-Z0-9._-]/g,"_").slice(-100)||"attachment";
    const path=groupId+"/"+user.id+"/"+uid()+"-"+safeName;
    const uploaded=await db().storage.from("class-chat-media").upload(path,file,{contentType:file.type,upsert:false});
    if(uploaded.error){await db().from("class_messages").delete().eq("id",message.data.id);status("sh20ChatStatus","Не удалось загрузить файл: "+uploaded.error.message);return;}
    const saved=await db().from("class_message_attachments").insert({message_id:message.data.id,group_id:groupId,uploaded_by:user.id,object_path:path,file_name:file.name.slice(0,180),mime_type:file.type,size_bytes:file.size});
    if(saved.error){await db().storage.from("class-chat-media").remove([path]);status("sh20ChatStatus","Файл загружен, но запись вложения не сохранилась.");return;}
    status("sh20ChatStatus","Вложение отправлено в чат.");window.schoolLoadClassChat?.();
  }
  async function startVoice() {
    if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder){status("sh20ChatStatus","Запись аудио не поддерживается этим браузером.");return;}
    try{
      recordingStream=await navigator.mediaDevices.getUserMedia({audio:true});recordingParts=[];
      recorder=new MediaRecorder(recordingStream);recorder.ondataavailable=e=>{if(e.data.size)recordingParts.push(e.data);};
      recorder.onstop=async()=>{recordingStream?.getTracks().forEach(t=>t.stop());recordingStream=null;const blob=new Blob(recordingParts,{type:recorder.mimeType||"audio/webm"});const ext=blob.type.includes("mp4")?"m4a":blob.type.includes("ogg")?"ogg":"webm";const file=new File([blob],"voice-note."+ext,{type:blob.type});await uploadChatFile(file);$("sh20VoiceRecord").textContent="● Записать голосовое";};
      recorder.start();$("sh20VoiceRecord").textContent="Остановить запись";status("sh20ChatStatus","Идёт запись голосового сообщения. Нажми кнопку ещё раз, чтобы отправить.");
    }catch(error){status("sh20ChatStatus","Не удалось начать запись: "+(error.message||"проверь разрешение микрофона"));}
  }
  async function init() {
    if(initialized)return;initialized=true;
    const {data,error}=await db().auth.getUser();user=data?.user||null;
    if(error||!user){status("sh20SyncStatus","Войди в аккаунт, чтобы открыть личные функции School Hub 2.0.");return;}
    await loadLearningData();await syncNotesFromCloud();applyAccessibility();initTimer();
    $("sh20GradeForm")?.addEventListener("submit",addGrade);
    $("sh20BackupExport")?.addEventListener("click",exportBackup);
    $("sh20BackupFile")?.addEventListener("change",async e=>{try{await restoreBackup(e.target.files?.[0]);}catch(err){status("sh20BackupStatus",err.message||"Не удалось восстановить копию.");}e.target.value="";});
    ["sh20LargeText","sh20HighContrast","sh20ReduceMotion"].forEach(id=>$(id)?.addEventListener("change",saveAccessibility));
    $("sh20PollForm")?.addEventListener("submit",createPoll);
    $("sh20ChatFile")?.addEventListener("change",async e=>{await uploadChatFile(e.target.files?.[0]);e.target.value="";});
    $("sh20VoiceRecord")?.addEventListener("click",()=>recorder?.state==="recording"?recorder.stop():startVoice());
    try{activeGroup=await getGroupId();await loadPolls(activeGroup);}catch{}
    if(navigator.onLine)flushQueue();
    db().auth.onAuthStateChange((_event,session)=>{
      const nextUser=session?.user||null;
      if(nextUser?.id===user?.id)return;
      setTimeout(async()=>{
        stopTimer(); user=nextUser; grades=[]; sessions=[]; notes=[]; queue=[]; activeGroup=null;
        if(!user){renderGrades();renderStudyStats();renderAchievements();status("sh20SyncStatus","Войди в аккаунт, чтобы открыть личные функции School Hub 2.0.");return;}
        await loadLearningData(); await syncNotesFromCloud(); applyAccessibility();
        const saved=read("timer",null); remaining=saved&&Number.isFinite(saved.remaining)?saved.remaining:25*60;
        if(saved?.running&&Number.isFinite(saved.endsAt))remaining=Math.max(0,Math.ceil((saved.endsAt-Date.now())/1000));
        drawTimer(); if(saved?.running&&remaining===0)completeSession();else if(saved?.running)startTimer();
        activeGroup=await getGroupId().catch(()=>null); if(activeGroup)await loadPolls(activeGroup);
      },0);
    });
  }
  window.initSchoolHub20=init;
  window.loadSchoolHubChatAttachments=loadAttachments;
  window.loadSchoolHubPolls=loadPolls;
  window.addEventListener("online",()=>{flushQueue();loadLearningData();syncNotesFromCloud();});
  window.addEventListener("schoolhub:notes-synced",renderAchievements);
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();