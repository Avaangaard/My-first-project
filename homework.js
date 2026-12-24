(() => {
  "use strict";
  let homeworkCache = [];
  let completedHomework = new Set();
  let homeworkChannel = null;
  let homeworkChannelGroup = null;
  const $ = id => document.getElementById(id);
  const el = (tag, cls, value) => {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (value !== undefined) node.textContent = value;
    return node;
  };
  const dueLabel = value => {
    if (!value) return "Без срока";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Срок не указан";
    return date.toLocaleString("ru-RU", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
  };
  const dueState = value => {
    if (!value) return "no-deadline";
    const date = new Date(value);
    const now = new Date();
    if (date < now) return "overdue";
    if (date.toDateString() === now.toDateString()) return "today";
    return "upcoming";
  };
  function renderHomework() {
    const form = $("homeworkForm");
    if (form) form.hidden = !currentUser || !activeClassGroupId;
    const host = $("homeworkList");
    if (!host) return;
    host.replaceChildren();
    if (!currentUser) {
      host.append(el("div", "empty", "Войди в аккаунт, чтобы открыть домашние задания."));
      return;
    }
    if (!activeClassGroupId) {
      host.append(el("div", "empty", "Сначала вступи в класс — тогда здесь появятся общие задания."));
      return;
    }
    if (!homeworkCache.length) {
      host.append(el("div", "empty", "Заданий пока нет. Можно добавить первое."));
      return;
    }
    homeworkCache.forEach(item => {
      const done = completedHomework.has(item.id);
      const card = el("article", "homework-card" + (done ? " is-done" : ""));
      const top = el("div", "homework-card-top");
      const subject = el("span", "homework-subject", item.subject || "Общее задание");
      const due = el("span", "homework-due " + dueState(item.due_at), dueLabel(item.due_at));
      top.append(subject, due);
      const title = el("h3", "homework-title", item.title);
      const description = el("p", "homework-description", item.description || "Подробности не добавлены.");
      const meta = el("div", "homework-meta", item.created_by === currentUser.id ? "Добавлено тобой" : "Задание класса");
      const actions = el("div", "homework-actions");
      const complete = el("button", done ? "ghost homework-complete done" : "primary-btn homework-complete", done ? "Выполнено" : "Отметить выполненным");
      complete.type = "button";
      complete.addEventListener("click", () => toggleHomeworkDone(item.id, done, complete));
      actions.append(complete);
      if (item.created_by === currentUser.id) {
        const remove = el("button", "ghost homework-delete", "Удалить");
        remove.type = "button";
        remove.addEventListener("click", async () => {
          if (!confirm("Удалить это домашнее задание для всего класса?")) return;
          const { error } = await window.schoolSupabaseClient.from("class_homework").delete().eq("id", item.id);
          if (error) { setHomeworkStatus("Не удалось удалить задание: " + error.message); return; }
          await loadClassHomework();
        });
        actions.append(remove);
      }
      card.append(top, title, description, meta, actions);
      host.append(card);
    });
  }
  async function toggleHomeworkDone(id, done, button) {
    if (!currentUser) return;
    button.disabled = true;
    const client = window.schoolSupabaseClient;
    const result = done
      ? await client.from("class_homework_completions").delete().eq("homework_id", id).eq("user_id", currentUser.id)
      : await client.from("class_homework_completions").insert({ homework_id: id, user_id: currentUser.id });
    button.disabled = false;
    if (result.error) { setHomeworkStatus("Не удалось обновить отметку: " + result.error.message); return; }
    await loadClassHomework();
  }
  function setHomeworkStatus(message) {
    const status = $("homeworkStatus");
    if (status) status.textContent = message;
  }
  async function loadClassHomework() {
    const host = $("homeworkList");
    if (!host) return;
    if (!currentUser) { renderHomework(); return; }
    if (!activeClassGroupId) {
      await loadClassAccess();
      if (!activeClassGroupId) { homeworkCache = []; completedHomework.clear(); renderHomework(); return; }
    }
    host.replaceChildren(el("div", "empty", "Загружаю задания…"));
    const client = window.schoolSupabaseClient;
    const { data, error } = await client.from("class_homework")
      .select("id,group_id,created_by,subject,title,description,due_at,created_at")
      .eq("group_id", activeClassGroupId)
      .order("due_at", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) {
      host.replaceChildren(el("div", "empty", "Не удалось загрузить задания: " + error.message));
      return;
    }
    homeworkCache = data || [];
    completedHomework = new Set();
    if (homeworkCache.length) {
      const ids = homeworkCache.map(item => item.id);
      const done = await client.from("class_homework_completions")
        .select("homework_id").eq("user_id", currentUser.id).in("homework_id", ids);
      if (!done.error) completedHomework = new Set((done.data || []).map(row => row.homework_id));
    }
    renderHomework();
    renderDashboard();
    if (homeworkChannelGroup !== activeClassGroupId) {
      if (homeworkChannel) client.removeChannel(homeworkChannel);
      homeworkChannelGroup = activeClassGroupId;
      homeworkChannel = client.channel("class-homework-" + activeClassGroupId)
        .on("postgres_changes", { event: "*", schema: "public", table: "class_homework", filter: "group_id=eq." + activeClassGroupId }, () => loadClassHomework())
        .subscribe();
    }
  }
  function renderDashboard() {
    const view = $("dashboardView");
    if (!view) return;
    const date = new Date();
    const greeting = $("dashboardGreeting");
    if (greeting) greeting.textContent = "Привет, " + (userProfile?.display_name || "ученик") + "!";
    const dateLabel = $("dashboardDate");
    if (dateLabel) dateLabel.textContent = date.toLocaleDateString("ru-RU", { weekday: "long", day: "numeric", month: "long" });
    const today = typeof iso === "function" ? iso(date) : date.toISOString().slice(0, 10);
    const lessons = (entries || []).filter(item => item.lesson_date === today && item.status !== "cancelled").sort((a,b) => a.lesson_number - b.lesson_number);
    const upcoming = homeworkCache.filter(item => !completedHomework.has(item.id) && (!item.due_at || new Date(item.due_at) >= new Date())).slice(0, 3);
    const statLessons = $("dashboardStatLessons");
    const statHomework = $("dashboardStatHomework");
    const statUnread = $("dashboardStatUnread");
    if (statLessons) statLessons.textContent = String(lessons.length);
    if (statHomework) statHomework.textContent = String(homeworkCache.filter(item => !completedHomework.has(item.id)).length);
    if (statUnread) statUnread.textContent = String(window.schoolUnreadCount || 0);
    const lessonHost = $("dashboardTodayLessons");
    if (lessonHost) {
      lessonHost.replaceChildren();
      if (!lessons.length) lessonHost.append(el("div", "empty", "На сегодня уроков нет."));
      lessons.slice(0, 5).forEach(item => {
        const row = el("div", "dashboard-list-row");
        const time = el("span", "dashboard-time", (item.start_time || "").slice(0,5));
        const name = el("strong", "", item.subject || "Урок");
        const room = el("small", "", item.room ? "Кабинет " + item.room : "");
        row.append(time, name, room);
        lessonHost.append(row);
      });
    }
    const homeworkHost = $("dashboardHomework");
    if (homeworkHost) {
      homeworkHost.replaceChildren();
      if (!upcoming.length) homeworkHost.append(el("div", "empty", "Нет невыполненных заданий на ближайшее время."));
      upcoming.forEach(item => {
        const row = el("div", "dashboard-list-row");
        row.append(el("strong", "", item.title), el("small", "", dueLabel(item.due_at)));
        homeworkHost.append(row);
      });
    }
    const owner = $("dashboardOwnerLink");
    if (owner) owner.hidden = currentUser?.id !== "74aceade-0c98-428a-a4b3-aeadc0dcd7d5";
  }
  window.loadClassHomework = loadClassHomework;
  window.renderDashboard = renderDashboard;
  function init() {
    $("homeworkForm")?.addEventListener("submit", async event => {
      event.preventDefault();
      if (!currentUser || !activeClassGroupId) { setHomeworkStatus("Сначала войди и вступи в класс."); return; }
      const form = event.currentTarget;
      const button = form.querySelector('button[type="submit"]');
      const subject = $("homeworkSubject").value.trim();
      const title = $("homeworkTitle").value.trim();
      const description = $("homeworkDescription").value.trim();
      const date = $("homeworkDueDate").value;
      const time = $("homeworkDueTime").value || "23:59";
      if (!title) return;
      button.disabled = true;
      setHomeworkStatus("Сохраняю задание…");
      const due_at = date ? new Date(date + "T" + time).toISOString() : null;
      const { error } = await window.schoolSupabaseClient.from("class_homework").insert({
        group_id: activeClassGroupId,
        created_by: currentUser.id,
        subject,
        title,
        description,
        due_at
      });
      button.disabled = false;
      if (error) { setHomeworkStatus("Не удалось сохранить задание: " + error.message); return; }
      form.reset();
      setHomeworkStatus("Задание добавлено. Участники класса получат уведомление.");
      await loadClassHomework();
    });
    $("homeworkRefresh")?.addEventListener("click", loadClassHomework);
    document.querySelectorAll(".quick-link[data-tab]").forEach(button => {
      button.addEventListener("click", () => {
        if (typeof activateTab === "function") activateTab(button.dataset.tab);
      });
    });
    $("dashboardOwnerLink")?.addEventListener("click", () => activateTab("controlCenter"));
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once: true });
  else init();
})();