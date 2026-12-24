const SUPABASE_URL = "https://zmrmzmvhtrcwfoltuwgm.supabase.co";
const SUPABASE_KEY = "sb_publishable_kSjJozDOPvIo6O3t73yIvQ_uLz_wgOv";
const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY);
const bellTimes=[["08:00","08:35"],["08:50","09:25"],["09:40","10:15"],["10:30","11:05"],["11:15","11:50"],["11:55","12:30"],["12:40","13:15"]];
const dayNames=["Вс","Пн","Вт","Ср","Чт","Пт","Сб"];
const dayFull=["Воскресенье","Понедельник","Вторник","Среда","Четверг","Пятница","Суббота"];
let selected = new Date(); selected.setHours(0,0,0,0);
let entries=[];
const iso=d=>`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;
function tick(){const d=new Date();document.querySelector("#clock").textContent=d.toLocaleTimeString("ru-RU",{hour:"2-digit",minute:"2-digit"});document.querySelector("#today").textContent=d.toLocaleDateString("ru-RU",{weekday:"long",day:"numeric",month:"long"});}
function renderDays(){
  const base=new Date(selected);
  base.setDate(base.getDate()-((base.getDay()+6)%7));
  const host=document.querySelector("#days");
  host.innerHTML="";
  for(let i=0;i<7;i++){
    const d=new Date(base);d.setDate(base.getDate()+i);
    const b=document.createElement("button");
    b.className="day"+(iso(d)===iso(selected)?" active":"");
    b.innerHTML=`<small>${dayNames[d.getDay()]}</small><b>${d.getDate()}</b>`;
    b.onclick=()=>{selected=d;renderDays();renderLessons();};
    host.append(b);
  }
  const end=new Date(base);end.setDate(end.getDate()+6);
  const fmt=d=>d.toLocaleDateString("ru-RU",{day:"numeric",month:"short"});
  document.querySelector("#weekLabel").textContent=fmt(base)+" — "+fmt(end);
  document.querySelector("#dayTitle").textContent=dayFull[selected.getDay()]+", "+selected.toLocaleDateString("ru-RU",{day:"numeric",month:"long"});
}
function shiftWeek(delta){
  selected=new Date(selected);
  selected.setDate(selected.getDate()+delta*7);
  renderDays();
  load();
}
function renderLessons(){const host=document.querySelector("#lessons");const rows=entries.filter(x=>x.lesson_date===iso(selected)).sort((a,b)=>a.lesson_number-b.lesson_number);host.innerHTML="";if(!rows.length){host.innerHTML='<div class="empty">На этот день уроки пока не добавлены.</div>';return;}rows.forEach((x,i)=>{if(i&&x.lesson_number>rows[i-1].lesson_number+1){}else if(i){const prev=rows[i-1];const gap=Math.max(0,Math.round((new Date(`2000-01-01T${x.start_time}`)-new Date(`2000-01-01T${prev.end_time}`))/60000));if(gap>0){const br=document.createElement("div");br.className="break";br.textContent=`Перемена · ${gap} мин`;host.append(br);}}
const el=document.createElement("div");const lessonEnd=new Date(`${x.lesson_date}T${x.end_time}`);const completed=x.status!=="cancelled"&&lessonEnd.getTime()<=Date.now();el.className="lesson"+(x.status==="cancelled"?" cancelled":"")+(completed?" completed":"");const n=document.createElement("div");n.className="num";n.textContent=x.lesson_number;const info=document.createElement("div");info.className="info";info.innerHTML=`<div class="subject"></div><div class="meta"></div>${x.status==="cancelled"?'<div class="cancel">УРОК ОТМЕНЁН</div>':""}`;info.querySelector(".subject").textContent=x.subject;info.querySelector(".meta").textContent=x.room?`Кабинет ${x.room}`:"";const time=document.createElement("div");time.className="time";time.textContent=x.start_time.slice(0,5)+"–"+x.end_time.slice(0,5);el.append(n,info,time);host.append(el);});}
function renderBells(){
  const minutes=time=>{const [h,m]=time.split(":").map(Number);return h*60+m;};
  document.querySelector("#bells").innerHTML=bellTimes.map((t,i)=>{
    const breakLength=i<bellTimes.length-1?minutes(bellTimes[i+1][0])-minutes(t[1]):0;
    return `<div class="bell-item">
      <div class="bell"><span>${i+1} урок</span><b>${t[0]}–${t[1]}</b></div>
      ${breakLength>0?`<div class="bell-break">Перемена · ${breakLength} мин</div>`:""}
    </div>`;
  }).join("");
}
async function load(){
  document.querySelector("#cloudState").textContent="Синхронизация…";
  const start=new Date(selected);
  start.setDate(start.getDate()-((start.getDay()+6)%7));
  const end=new Date(start);end.setDate(end.getDate()+6);
  const {data,error}=await db.from("schedule_entries").select("*").eq("class_name","10А").gte("lesson_date",iso(start)).lte("lesson_date",iso(end)).order("lesson_date").order("lesson_number");
  if(error){document.querySelector("#cloudState").textContent="Ошибка соединения";console.error(error);return;}
  entries=data||[];
  document.querySelector("#cloudState").textContent="Обновлено из облака";
  renderLessons();
}
document.querySelector("#refresh").onclick=load;
document.querySelector("#reloadApp").onclick=async()=>{
  const button=document.querySelector("#reloadApp");
  button.disabled=true;
  button.textContent="Проверяю обновления…";
  try{
    if("serviceWorker" in navigator){
      const registration=await navigator.serviceWorker.getRegistration("./");
      if(registration){
        await registration.update();
        if(registration.waiting) registration.waiting.postMessage({type:"SKIP_WAITING"});
        if(registration.installing){
          await new Promise(resolve=>{
            const worker=registration.installing;
            if(!worker){resolve();return;}
            worker.addEventListener("statechange",()=>{if(worker.state==="activated"||worker.state==="redundant")resolve();});
            setTimeout(resolve,5000);
          });
        }
      }
    }
  }catch(error){console.warn("Не удалось проверить обновление:",error);}
  window.location.reload();
};
document.querySelector("#prevWeek").onclick=()=>shiftWeek(-1);
document.querySelector("#nextWeek").onclick=()=>shiftWeek(1);
db.channel("schedule-live").on("postgres_changes",{event:"*",schema:"public",table:"schedule_entries"},()=>load()).subscribe();
tick();setInterval(tick,1000);setInterval(renderLessons,30000);renderDays();renderBells();load();
if("serviceWorker"in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(console.warn));