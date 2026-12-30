/* AI-администратор: плашка-виджет для любого существующего сайта.
 *
 * Подключение (2 строки в конце <body> сайта клуба):
 *   <script src="https://api.example.ru/widget.js"
 *           data-tenant="fitdemo"
 *           data-api="https://api.example.ru" async></script>
 *
 * Ничего собирать не нужно: один файл, без зависимостей, стили изолированы в Shadow DOM.
 * Секреты сюда не кладутся: tenant slug — публичный, API защищён CORS-whitelist и лимитами на сервере.
 */
(function () {
  "use strict";
  var script = document.currentScript;
  if (!script || document.getElementById("ai-admin-host")) return;

  var TENANT = script.getAttribute("data-tenant") || "fitdemo";
  var API = (script.getAttribute("data-api") || "").replace(/\/$/, "");
  var POSITION = script.getAttribute("data-position") || "right"; // right | left
  const demo = script.hasAttribute("data-demo");
  const side = POSITION === "left" ? "left" : "right";
  const storageKey = "ai_admin_session_" + TENANT;
  let sessionId;
  // Браузер может запрещать localStorage во встроенном виджете.
  try { sessionId = localStorage.getItem(storageKey); } catch {}
  const config = {
    title: "AI-администратор", subtitle: "На связи 24/7",
    welcome: "Здравствуйте! Подскажу расписание, помогу выбрать абонемент или оставить заявку на пробное занятие.",
    color: "#2957fa", telegram_url: "", consent_url: "/privacy-demo",
    quick_replies: ["Сколько стоит абонемент?", "Записаться на пробное", "Нужен оператор"]
  };

  const host = document.createElement("div");
  host.id = "ai-admin-host";
  const root = host.attachShadow({ mode: "open" });
  document.body.appendChild(host);
  const sparkle = `<svg viewBox="0 0 24 24" aria-hidden="true">
    <path d="M10 4C11.6 11 12 11.4 19 13 12 14.6 11.6 15 10 22 8.4 15 8 14.6 1 13 8 11.4 8.4 11 10 4Z"/>
    <path d="M19 1v6m-3-3h6"/></svg>`;
  const cross = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M6 18 18 6"/></svg>';
  root.innerHTML = `
    <style>
      :host {
        all:initial;
        position:fixed;
        z-index:2147483000;
        ${side}:24px;
        bottom:max(22px,env(safe-area-inset-bottom));
        font: 400 15px/1.45 Manrope,system-ui,sans-serif;
        color:#14161a;
        --c:#2957fa;
        --shadow:0 12px 54px #10192f29,0 2px 8px #11192d12;
      }
      * { box-sizing:border-box }
      [hidden] { display:none !important }
      button,input { font:inherit; color:inherit; border:0; background:none; padding:0 }
      button { cursor:pointer; font-weight:700 }
      button:disabled { opacity:.55; cursor:wait }
      button:focus-visible, a:focus-visible { outline:3px solid #7295ff; outline-offset:2px }
      svg { width:22px; height:22px; fill:none; stroke:currentColor; stroke-width:1.9; stroke-linecap:round; stroke-linejoin:round }
      .fab,.head,.row,.lead-title { display:flex; align-items:center; gap:12px }
      .fab {
        padding:7px 21px 7px 7px;
        border-radius:40px;
        text-align:left;
        background:white;
        box-shadow:var(--shadow);
        transition:transform .2s;
      }
      .avatar,.icon { display:grid; place-items:center; flex:none; border-radius:50% }
      .avatar { position:relative; background:var(--c); color:white; width:48px; height:48px }
      .avatar svg { width:27px; height:27px; stroke-width:1.65 }
      .avatar:after { content:""; position:absolute; bottom:0; right:0; width:10px; height:10px; border:2px solid white; border-radius:50%; background:#20c478 }
      .title { display:block; font-size:15px; font-weight:800; letter-spacing:-.025em }
      .sub { display:block; font-size:12px; font-weight:550; color:#626978; margin-top:1px }
      .panel {
        display:flex;
        flex-direction:column;
        width:min(402px,100vw - 48px);
        height:min(624px,100vh - 48px);
        height:min(624px,100dvh - 48px);
        border-radius:24px;
        overflow:hidden;
        box-shadow:var(--shadow);
        background:white;
        border:1px solid #e6e8ed;
      }
      .head { padding:16px 18px; border-bottom:1px solid #e8ebf2 }
      .head .avatar { width:42px; height:42px }
      .head .title { font-size:16px }
      .icon { width:38px; height:38px; background:#f2f4f8; margin-left:auto }
      .feed { flex:1; overflow:auto; overscroll-behavior:contain; padding:18px 16px; background:#f4f6fa }
      .msgs { display:flex; flex-direction:column; gap:12px }
      .msg { max-width:90%; padding:12px 15px; border-radius:18px; white-space:pre-wrap; overflow-wrap:anywhere; font-size:14px; line-height:1.55; font-weight:500 }
      .bot { align-self:flex-start; background:white; border-bottom-left-radius:5px }
      .user { align-self:flex-end; background:var(--c); color:white; border-bottom-right-radius:5px }
      .typing { font-size:13px; color:#626978; padding:12px 4px 0 }
      .chips { display:flex; flex-wrap:wrap; gap:8px; margin-top:18px }
      .chip { font-size:13px; padding:9px 13px; color:var(--c); border-radius:24px; background:white; border:1px solid #d5def6; text-decoration:none }
      .row { padding:14px; gap:10px; border-top:1px solid #e8ebf2 }
      input:not([type=checkbox]) { min-width:0; width:100%; border:1px solid #dce1ea; padding:11px 14px; border-radius:12px; font-size:16px }
      input::placeholder { color:#6b7280; font-size:14px }
      input:focus { outline:2px solid var(--c); outline-offset:-1px }
      .send { background:var(--c); color:white; height:46px; border-radius:12px }
      .row .send { width:46px }
      .leadform { margin-top:14px; display:grid; gap:12px; background:white; padding:16px; border-radius:18px }
      .lead-title { font-weight:800; line-height:1.25; gap:6px }
      .lead-title .icon { width:32px; height:32px }
      .lead-title svg { width:18px; height:18px }
      .leadform label { display:flex; gap:9px; font-size:12px; color:#485166; cursor:pointer }
      input[type=checkbox] { margin:2px 0 0; width:18px; height:18px; flex:none; accent-color:var(--c) }
      .leadform a { color:inherit }
      .hint,.error { font-size:13px; color:#565e71; overflow-wrap:anywhere }
      .error { color:#b0202c }
      @media (hover:hover) {
        .fab:hover { transform:translateY(-3px) }
        .chip:hover { background:var(--c); color:white }
        .icon:hover,.send:hover { filter:brightness(.93) }
      }
      @media (max-width:960px) {
        .fab { padding:3px }
        .fab .label { display:none }
      }
      @media (max-width:640px) {
        :host { ${side}:16px; bottom:max(16px,env(safe-area-inset-bottom)) }
        .avatar { width:52px; height:52px }
        .panel { position:fixed; inset:0; width:100%; height:100%; height:100dvh; border:0; border-radius:0; padding-block:env(safe-area-inset-top) env(safe-area-inset-bottom) }
      }
      @media (prefers-reduced-motion:reduce) { .fab { transition:none } }
    </style>
    <button class="fab" id="fab" aria-label="Открыть чат с AI-администратором" aria-controls="panel" aria-expanded="false">
      <span class="avatar">${sparkle}</span>
      <span class="label"><span class="title" id="label"></span><span class="sub" id="status"></span></span>
    </button>
    <section class="panel" id="panel" role="dialog" aria-labelledby="title" hidden>
      <div class="head">
        <span class="avatar">${sparkle}</span>
        <div><div class="title" id="title"></div><div class="sub" id="subtitle"></div></div>
        <button class="icon" id="close" aria-label="Закрыть чат">${cross}</button>
      </div>
      <div class="feed" id="feed">
        <div class="msgs" id="msgs" role="log"><div class="msg bot" id="welcome"></div></div>
        <div class="typing" id="typing" role="status" hidden>Администратор печатает…</div>
        <div class="chips" id="chips"></div>
        <form class="leadform" id="leadform" hidden>
          <div class="lead-title">Заявка на пробное занятие
            <button type="button" class="icon" id="cancel" aria-label="Скрыть форму">${cross}</button>
          </div>
          <div class="hint" id="subject" hidden></div>
          <div class="hint" id="demo" hidden>Демо-форма. Используйте вымышленные данные.</div>
          <input type="text" id="lname" placeholder="Ваше имя" aria-label="Ваше имя" maxlength="100" autocomplete="name">
          <input type="tel" id="lphone" placeholder="Номер телефона" aria-label="Номер телефона" required minlength="7" maxlength="30" autocomplete="tel">
          <label><input type="checkbox" id="lconsent" required>
            <span>Соглашаюсь с <a id="consentlink" target="_blank" rel="noopener">политикой обработки персональных данных</a></span>
          </label>
          <div class="error" id="error" role="alert" hidden></div>
          <button class="send" id="submit" type="submit">Отправить заявку</button>
        </form>
      </div>
      <form class="row" id="form">
        <input type="text" id="input" placeholder="Напишите сообщение…" aria-label="Сообщение" maxlength="2000" autocomplete="off">
        <button class="send icon" type="submit" id="send" aria-label="Отправить сообщение">
          <svg viewBox="0 0 24 24"><path d="M12 20V4m-7 7 7-7 7 7"/></svg>
        </button>
      </form>
    </section>`;

  const $ = id => root.getElementById(id);
  const panel = $("panel"), feed = $("feed"), chips = $("chips"), lead = $("leadform");
  const input = $("input");
  $("demo").hidden = !demo;
  let previousFocus;
  let busy = false;

  function applyConfig() {
    host.style.setProperty("--c", config.color || "#2957fa");
    $("label").textContent = $("title").textContent = config.title;
    $("status").textContent = $("subtitle").textContent = config.subtitle;
    $("consentlink").href = new URL(config.consent_url || "#", new URL(API || "/", location.href));
    $("welcome").textContent = config.welcome;
    chips.replaceChildren();
    for (const question of config.quick_replies || []) {
      const button = document.createElement("button");
      button.className = "chip";
      button.textContent = question;
      button.onclick = () => send(question);
      chips.appendChild(button);
    }
    if (config.telegram_url) {
      const link = document.createElement("a");
      link.href = config.telegram_url;
      link.target = "_blank";
      link.rel = "noopener";
      link.className = "chip";
      link.textContent = "Мы в Telegram";
      chips.appendChild(link);
    }
  }

  function showLead(show) {
    lead.hidden = !show;
    $("form").hidden = show;
    $("error").hidden = true;
    chips.hidden = show || busy;
    feed.scrollTop = feed.scrollHeight;
  }

  function setBusy(value) {
    busy = value;
    $("send").disabled = $("submit").disabled = $("cancel").disabled = value;
    $("typing").hidden = !value || !lead.hidden;
    chips.hidden = value || !lead.hidden;
    feed.scrollTop = feed.scrollHeight;
  }

  function addMsg(text, who) {
    const message = document.createElement("div");
    message.className = "msg " + who;
    message.textContent = text;
    $("msgs").appendChild(message);
    return message;
  }

  async function api(path, body) {
    const response = await fetch(API + path, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ tenant: TENANT, session_id: sessionId, ...body })
    });
    if (!response.ok) throw new Error("HTTP " + response.status);
    return response.json();
  }

  async function send(text, subject = "") {
    text = text.trim();
    if (!text || busy) return;
    showLead(false);
    addMsg(text, "user");
    setBusy(true);
    let response;
    try {
      const res = await api("/api/chat", { message: text, source: "web" });
      if (res.session_id) {
        sessionId = res.session_id;
        try { localStorage.setItem(storageKey, sessionId); } catch {}
      }
      response = addMsg(res.reply || "Уточните вопрос или напишите «оператор».", "bot");
      if (res.intent === "lead_request") {
        if (root.activeElement === input) $("close").focus({ preventScroll: true });
        $("subject").textContent = subject.slice(0, 500);
        $("subject").hidden = !subject;
        showLead(true);
      }
    } catch {
      addMsg("Не удалось получить ответ. Проверьте подключение и повторите вопрос через минуту.", "bot");
    } finally {
      setBusy(false);
      // Начало длинного ответа не должно уезжать за верхнюю границу.
      if (response && lead.hidden && response.getBoundingClientRect().top < feed.getBoundingClientRect().top) {
        feed.scrollTop -= feed.getBoundingClientRect().top - response.getBoundingClientRect().top + 12;
      }
    }
  }

  function open() {
    if (!panel.hidden) return;
    previousFocus = document.activeElement;
    $("fab").hidden = true;
    $("fab").setAttribute("aria-expanded", "true");
    panel.hidden = false;
    const focusTarget = !lead.hidden || matchMedia("(max-width:640px)").matches ? $("close") : input;
    focusTarget.focus({ preventScroll: true });
  }
  function close() {
    panel.hidden = true;
    $("fab").hidden = false;
    $("fab").setAttribute("aria-expanded", "false");
    (previousFocus && previousFocus !== host ? previousFocus : $("fab")).focus({ preventScroll: true });
  }

  window.AIAdminAssistant = {
    open, close,
    ask(text, subject) { open(); send(text, subject); }
  };
  $("fab").onclick = open;
  $("close").onclick = close;
  $("cancel").onclick = () => { showLead(false); input.focus(); };
  root.addEventListener("keydown", event => {
    if (event.key === "Escape" && !panel.hidden) close();
    if (event.key === "Tab" && !panel.hidden && matchMedia("(max-width:640px)").matches) {
      const first = $("close");
      const last = lead.hidden ? (busy ? input : $("send")) : (busy ? $("consentlink") : $("submit"));
      if ((event.shiftKey && root.activeElement === first) || (!event.shiftKey && root.activeElement === last)) {
        event.preventDefault();
        (event.shiftKey ? last : first).focus();
      }
    }
  });
  $("form").onsubmit = event => {
    event.preventDefault();
    if (!busy && input.value.trim()) {
      send(input.value);
      input.value = "";
    }
  };
  lead.onsubmit = async event => {
    event.preventDefault();
    if (busy) return;
    const phone = $("lphone").value.trim();
    const error = $("error");
    if (phone.replace(/\D/g, "").length < 7 || /[^\d+()\s-]/.test(phone)) {
      error.textContent = "Проверьте номер телефона.";
      error.hidden = false;
      $("lphone").focus();
      return;
    }
    setBusy(true);
    $("submit").textContent = "Отправляем…";
    try {
      await api("/api/leads", {
        name: $("lname").value.trim() || null, phone, consent: $("lconsent").checked,
        comment: $("subject").hidden ? "Заявка с виджета на сайте" : $("subject").textContent
      });
      lead.reset();
      addMsg(demo ? "Тестовая заявка принята. Это демонстрация, звонка не будет."
                  : "Спасибо! Заявка принята. Время занятия подтвердит администратор.", "bot");
      showLead(false);
    } catch {
      error.textContent = "Не удалось отправить заявку. Проверьте подключение и попробуйте ещё раз.";
      error.hidden = false;
    } finally {
      $("submit").textContent = "Отправить заявку";
      setBusy(false);
    }
  };

  applyConfig();
  fetch(API + "/api/public/config?tenant=" + encodeURIComponent(TENANT))
    .then(response => response.ok ? response.json() : null)
    .then(data => {
      if (data) {
        Object.assign(config, data);
        applyConfig();
      }
    })
    .catch(() => { /* Оставляем локальную конфигурацию. */ });
})();
