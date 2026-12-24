(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const setStatus = message => { const el=$("optimizationStatus"); if(el) el.textContent=message; };
  const setOverall = (text, state) => {
    const el=$("optimizationOverall"); if(!el)return;
    el.textContent=text; el.dataset.state=state||"neutral";
  };
  const rows = [
    ["Навигация и вкладки",()=>{
      const buttons=[...document.querySelectorAll(".tab-btn[data-tab]")];
      const missing=buttons.filter(button=>!document.getElementById(button.dataset.tab+"View"));
      return missing.length?"Не найдены разделы: "+missing.map(button=>button.dataset.tab).join(", "):"Связи вкладок проверены ("+buttons.length+")";
    }],
    ["Интернет-соединение",()=>navigator.onLine?"Подключено":"Нет соединения"],
    ["Авторизация",async()=> {
      try {
        if(typeof db==="undefined"||!db.auth)return "Клиент Supabase не найден";
        const {data,error}=await db.auth.getSession();
        if(error)return "Ошибка проверки";
        return data?.session?"Выполнен вход":"Гостевой режим";
      } catch { return "Не удалось проверить"; }
    }],
    ["Локальное хранилище",()=> {
      try { const k="__optimization_test__"; localStorage.setItem(k,"1");localStorage.removeItem(k);return "Доступно"; }
      catch { return "Недоступно"; }
    }],
    ["Service Worker",async()=> {
      if(!("serviceWorker" in navigator))return "Не поддерживается";
      const reg=await navigator.serviceWorker.getRegistration();
      return reg?"Зарегистрирован":"Не зарегистрирован";
    }]
  ];
  function renderRows(results) {
    const host=$("optimizationChecks"); if(!host)return;
    host.replaceChildren();
    results.forEach(([name,value])=>{
      const row=document.createElement("div");row.className="optimization-check";
      const label=document.createElement("span");label.textContent=name;
      const status=document.createElement("strong");status.textContent=value;
      row.append(label,status);host.append(row);
    });
  }
  async function diagnostics() {
    setStatus("Проверяю компоненты приложения…");
    const results=[];
    for(const [name,check] of rows){
      let value;
      try{value=await check();}catch{value="Ошибка проверки";}
      results.push([name,value]);
    }
    renderRows(results);
    const bad=results.some(([,v])=>/нет соединения|недоступно|не зарегистрирован|ошибка/i.test(v));
    setOverall(bad?"Есть замечания":"Проверка завершена",bad?"warning":"success");
    setStatus("Диагностика завершена. Проверено компонентов: "+results.length+".");
  }
  async function checkConnection() {
    setStatus(navigator.onLine?"Интернет доступен. Проверяю авторизацию…":"Устройство сейчас офлайн.");
    await diagnostics();
  }
  async function checkUpdate() {
    if(!("serviceWorker" in navigator)){setStatus("Этот браузер не поддерживает обновление через Service Worker.");return;}
    try{
      const reg=await navigator.serviceWorker.getRegistration();
      if(!reg){setStatus("Service Worker не зарегистрирован. Перезагрузи страницу после подключения к интернету.");return;}
      await reg.update();
      setStatus(reg.waiting?"Найдено обновление. Нажми «Проверить и применить».":"Запрос обновления выполнен. Если сервер опубликует новую версию, она установится автоматически.");
    }catch(error){setStatus("Не удалось проверить обновление: "+(error?.message||"ошибка"));}
  }
  async function applyUpdate() {
    if(!("serviceWorker" in navigator)){setStatus("Обновление недоступно в этом браузере.");return;}
    try{
      const reg=await navigator.serviceWorker.getRegistration();
      if(!reg){setStatus("Регистрация Service Worker не найдена.");return;}
      await reg.update();
      let worker=reg.waiting;
      if(!worker&&reg.installing){
        worker=reg.installing;
        await new Promise(resolve=>{
          const done=()=>{if(worker.state==="installed"||worker.state==="redundant")resolve();};
          worker.addEventListener("statechange",done);
          setTimeout(resolve,8000);
        });
        worker=reg.waiting;
      }
      if(!worker){setStatus("Новая версия пока не обнаружена. Можно отдельно перезагрузить приложение.");return;}
      navigator.serviceWorker.addEventListener("controllerchange",()=>location.reload(),{once:true});
      worker.postMessage({type:"SKIP_WAITING"});
      setStatus("Обновление установлено. Перезагружаю приложение…");
    }catch(error){setStatus("Не удалось применить обновление: "+(error?.message||"ошибка"));}
  }
  function showStorage() {
    let localBytes=0;
    try{for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);localBytes+=(k.length+(localStorage.getItem(k)||"").length)*2;}}catch{}
    const text="Локальные настройки и кэш браузера: примерно "+(localBytes/1024).toFixed(1)+" КБ.";
    const el=$("storageInfo");if(el)el.textContent=text;
    if(navigator.storage?.estimate){
      navigator.storage.estimate().then(info=>{
        if(el&&info.quota){el.textContent=text+" Доступно хранилище браузера: "+(info.usage/1024/1024).toFixed(1)+" из "+(info.quota/1024/1024).toFixed(0)+" МБ.";}
      }).catch(()=>{});
    }
  }
  function refreshData() {
    ["refresh","refreshClassNotifications","refreshHistory","refreshPlatformActivity","controlCenterRefresh"].forEach(id=>$(id)?.click());
    setStatus("Отправлены команды обновления доступных разделов. Некоторые данные обновляются только при открытии соответствующей вкладки.");
  }
  function init() {
    $("appReloadButton")?.addEventListener("click",()=>location.reload());
    $("appUpdateCheckButton")?.addEventListener("click",checkUpdate);
    $("appConnectionCheckButton")?.addEventListener("click",checkConnection);
    $("appRefreshDataButton")?.addEventListener("click",refreshData);
    $("runDiagnosticsButton")?.addEventListener("click",diagnostics);
    $("appApplyUpdateButton")?.addEventListener("click",applyUpdate);
    $("storageCheckButton")?.addEventListener("click",showStorage);
    const browser=$("browserInfo");
    if(browser)browser.textContent=(navigator.userAgentData?.platform||navigator.platform||"Устройство")+" · "+(navigator.language||"язык не определён");
    showStorage();
    diagnostics();
  }
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
})();