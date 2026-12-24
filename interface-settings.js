(() => {
  "use strict";
  const SUPABASE_URL = "https://zmrmzmvhtrcwfoltuwgm.supabase.co";
  const SUPABASE_KEY = "sb_publishable_kSjJozDOPvIo6O3t73yIvQ_uLz_wgOv";
  const client = window.schoolSupabaseClient || window.supabase?.createClient?.(SUPABASE_URL, SUPABASE_KEY, {auth:{persistSession:true,autoRefreshToken:true,detectSessionInUrl:true,storage:window.localStorage}});
  if (!client) return;

  const labels = {
    chat: "Чат класса",
    members: "Участники",
    notifications: "Уведомления",
    holidays: "Праздники и каникулы",
    history: "История",
    management: "Управление",
    profile: "Мой профиль",
    optimization: "Оптимизация",
    interfaceSettings: "Настройки интерфейса",
    controlCenter: "Центр управления"
  };
  let userKey = "guest";
  let currentConfig = { order: [], hidden: [] };
  let applying = false;
  let timer = null;

  const key = () => "schoolPlatformNav_" + userKey;
  const readConfig = () => {
    try {
      const parsed = JSON.parse(localStorage.getItem(key()) || "{}");
      return {
        order: Array.isArray(parsed.order) ? parsed.order : [],
        hidden: Array.isArray(parsed.hidden) ? parsed.hidden.filter(id => id !== "interfaceSettings") : []
      };
    } catch {
      return { order: [], hidden: [] };
    }
  };
  const saveConfig = () => {
    try { localStorage.setItem(key(), JSON.stringify(currentConfig)); } catch {}
  };

  function navButtons() {
    return [...document.querySelectorAll("#extraTabsNav > .tab-btn")];
  }

  function applyConfig() {
    const nav = document.querySelector("#extraTabsNav");
    if (!nav || applying) return;
    const buttons = navButtons();
    if (!buttons.length) return;
    applying = true;
    const byId = new Map(buttons.map(button => [button.dataset.tab, button]));
    const order = [...currentConfig.order.filter(id => byId.has(id))];
    buttons.forEach(button => { if (!order.includes(button.dataset.tab)) order.push(button.dataset.tab); });
    const liveOrder = buttons.map(button => button.dataset.tab);
    if (liveOrder.join("|") !== order.join("|")) order.forEach(id => nav.append(byId.get(id)));
    buttons.forEach(button => {
      button.hidden = button.dataset.tab !== "interfaceSettings" && currentConfig.hidden.includes(button.dataset.tab);
      button.setAttribute("aria-hidden", String(button.hidden));
    });
    const empty = document.querySelector("#extraTabsEmpty");
    if (empty) empty.hidden = buttons.some(button => !button.hidden);
    applying = false;
    renderControls();
  }

  function moveTab(id, direction) {
    const ids = navButtons().map(button => button.dataset.tab);
    const index = ids.indexOf(id);
    const next = index + direction;
    if (index < 0 || next < 0 || next >= ids.length) return;
    [ids[index], ids[next]] = [ids[next], ids[index]];
    currentConfig.order = ids;
    saveConfig();
    applyConfig();
  }

  function renderControls() {
    const host = document.querySelector("#personalNavControls");
    if (!host) return;
    const ids = navButtons().map(button => button.dataset.tab);
    host.replaceChildren();
    if (!ids.length) {
      const empty = document.createElement("p");
      empty.className = "auth-copy";
      empty.textContent = "Дополнительные разделы появятся после входа в аккаунт.";
      host.append(empty);
      return;
    }
    ids.forEach((id, index) => {
      const row = document.createElement("div");
      row.className = "personal-nav-row";
      const label = document.createElement("label");
      label.className = "personal-nav-label";
      const checkbox = document.createElement("input");
      checkbox.type = "checkbox";
      checkbox.checked = id === "interfaceSettings" || !currentConfig.hidden.includes(id);
      checkbox.disabled = id === "interfaceSettings";
      if (checkbox.disabled) checkbox.title = "Этот раздел всегда остаётся доступен, чтобы можно было вернуть скрытые вкладки.";
      checkbox.addEventListener("change", () => {
        if (id === "interfaceSettings") return;
        currentConfig.hidden = checkbox.checked
          ? currentConfig.hidden.filter(value => value !== id)
          : [...new Set([...currentConfig.hidden, id])];
        saveConfig();
        applyConfig();
      });
      const name = document.createElement("span");
      name.textContent = labels[id] || id;
      label.append(checkbox, name);
      const actions = document.createElement("div");
      actions.className = "personal-nav-actions";
      const up = document.createElement("button");
      up.type = "button";
      up.className = "ghost";
      up.textContent = "↑";
      up.title = "Переместить выше";
      up.disabled = index === 0;
      up.addEventListener("click", () => moveTab(id, -1));
      const down = document.createElement("button");
      down.type = "button";
      down.className = "ghost";
      down.textContent = "↓";
      down.title = "Переместить ниже";
      down.disabled = index === ids.length - 1;
      down.addEventListener("click", () => moveTab(id, 1));
      actions.append(up, down);
      row.append(label, actions);
      host.append(row);
    });
  }

  function installPanel() {
    const form = document.querySelector("#interfaceSettingsForm");
    if (!form || document.querySelector("#personalNavSettings")) return;
    const section = document.createElement("section");
    section.id = "personalNavSettings";
    section.className = "settings-section";
    const title = document.createElement("div");
    title.className = "eyebrow";
    title.textContent = "МОИ РАЗДЕЛЫ";
    const heading = document.createElement("h3");
    heading.className = "personal-nav-heading";
    heading.textContent = "Настройка вкладок";
    const description = document.createElement("p");
    description.className = "auth-copy";
    description.textContent = "Скрывай ненужные разделы и меняй их порядок. Настройки сохраняются отдельно для этого аккаунта на данном устройстве. Вкладка настроек всегда остаётся доступной.";
    const host = document.createElement("div");
    host.id = "personalNavControls";
    host.className = "personal-nav-controls";
    const reset = document.createElement("button");
    reset.type = "button";
    reset.className = "ghost personal-nav-reset";
    reset.textContent = "Вернуть стандартный порядок";
    reset.addEventListener("click", () => {
      currentConfig = { order: [], hidden: [] };
      saveConfig();
      applyConfig();
    });
    section.append(title, heading, description, host, reset);
    const saveButton = form.querySelector("#saveProfileSettings");
    if (saveButton) form.insertBefore(section, saveButton);
    else form.append(section);
    renderControls();
  }

  function scheduleApply() {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!applying) applyConfig();
    }, 80);
  }

  async function init() {
    const { data } = await client.auth.getSession();
    userKey = data?.session?.user?.id || "guest";
    currentConfig = readConfig();
    installPanel();
    applyConfig();
    const nav = document.querySelector("#extraTabsNav");
    if (nav) new MutationObserver(scheduleApply).observe(nav, { childList: true });
    client.auth.onAuthStateChange((_event, session) => {
      userKey = session?.user?.id || "guest";
      currentConfig = readConfig();
      installPanel();
      scheduleApply();
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }
})();