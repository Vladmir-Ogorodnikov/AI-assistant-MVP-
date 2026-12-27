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
  var sessionId = localStorage.getItem("ai_admin_session_" + TENANT);
  var config = {
    title: "AI-администратор", subtitle: "на связи 24/7 · отвечает сразу",
    welcome: "Здравствуйте! Помогу по услугам и абонементам, а заявку на пробное занятие передам администратору.",
    color: "#16a34a", telegram_url: "", consent_url: "#",
    quick_replies: ["Сколько стоит абонемент?", "Записаться на пробное", "Нужен оператор"]
  };

  var host = document.createElement("div");
  host.id = "ai-admin-host";
  host.style.cssText = "position:fixed;z-index:2147483000;" + (POSITION === "left" ? "left:20px;" : "right:20px;") + "bottom:20px;font-family:system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;";
  document.body.appendChild(host);
  var root = host.attachShadow({ mode: "open" });

  root.innerHTML =
    "<style>" +
    "*{box-sizing:border-box}" +
    "button{font-family:inherit;cursor:pointer}" +
    ".fab{width:60px;height:60px;border:none;border-radius:50%;background:var(--c);color:#fff;font-size:24px;box-shadow:0 8px 24px rgba(0,0,0,.25);display:flex;align-items:center;justify-content:center}" +
    ".panel{position:absolute;bottom:72px;" + (POSITION === "left" ? "left:0;" : "right:0;") + "width:min(380px,calc(100vw - 24px));height:min(600px,calc(100vh - 110px));background:#fff;border-radius:16px;box-shadow:0 20px 60px rgba(0,0,0,.3);display:none;flex-direction:column;overflow:hidden;border:1px solid #e5e7eb}" +
    ".panel.open{display:flex}" +
    ".head{background:var(--c);color:#fff;padding:14px 16px;display:flex;gap:10px;align-items:center}" +
    ".ava{width:38px;height:38px;border-radius:50%;background:rgba(255,255,255,.25);display:flex;align-items:center;justify-content:center;font-weight:700}" +
    ".title{font-weight:700;font-size:15px;line-height:1.2}.sub{font-size:12px;opacity:.9}" +
    ".close{margin-left:auto;background:none;border:none;color:#fff;font-size:18px}" +
    ".msgs{flex:1;overflow-y:auto;padding:14px;background:#f8fafc;display:flex;flex-direction:column;gap:10px}" +
    ".msg{max-width:85%;padding:10px 12px;border-radius:14px;font-size:14px;line-height:1.45;white-space:pre-wrap;word-break:break-word}" +
    ".msg.bot{background:#fff;border:1px solid #e5e7eb;border-bottom-left-radius:4px;align-self:flex-start}" +
    ".msg.user{background:var(--c);color:#fff;border-bottom-right-radius:4px;align-self:flex-end}" +
    ".chips{display:flex;gap:8px;flex-wrap:wrap;padding:0 14px 10px;background:#f8fafc}" +
    ".chip{border:1px solid var(--c);color:var(--c);background:#fff;border-radius:999px;padding:7px 12px;font-size:13px}" +
    ".row{display:flex;gap:8px;padding:12px;border-top:1px solid #e5e7eb;background:#fff}" +
    "input[type=text],input[type=tel]{flex:1;border:1px solid #d1d5db;border-radius:10px;padding:10px 12px;font-size:14px;min-width:0}" +
    ".send{background:var(--c);color:#fff;border:none;border-radius:10px;padding:0 16px;font-size:14px}" +
    ".leadform{display:none;flex-direction:column;gap:8px;padding:12px;border-top:1px solid #e5e7eb;background:#fffbeb;font-size:13px}" +
    ".leadform.show{display:flex}.leadform label{display:flex;gap:8px;align-items:flex-start}" +
    ".typing{font-size:12px;color:#94a3b8;padding:0 14px 6px;background:#f8fafc;display:none}" +
    "</style>" +
    '<div class="panel" id="panel">' +
      '<div class="head"><div class="ava">AI</div><div><div class="title" id="t"></div><div class="sub" id="st"></div></div>' +
      '<button class="close" id="close" aria-label="Закрыть">✕</button></div>' +
      '<div class="msgs" id="msgs"></div><div class="typing" id="typing">Администратор печатает…</div>' +
      '<div class="chips" id="chips"></div>' +
      '<form class="leadform" id="leadform">' +
        '<strong>Заявка на пробное занятие</strong>' +
        '<input type="text" id="lname" placeholder="Ваше имя" autocomplete="name">' +
        '<input type="tel" id="lphone" placeholder="+7 (___) ___-__-__ *" required autocomplete="tel">' +
        '<label><input type="checkbox" id="lconsent" required> <span>Соглашаюсь с <a href="#" id="consentlink" target="_blank" rel="noopener">политикой обработки персональных данных</a></span></label>' +
        '<button class="send" type="submit" style="padding:10px">Отправить заявку</button>' +
      "</form>" +
      '<form class="row" id="form"><input type="text" id="input" placeholder="Напишите сообщение…" autocomplete="off"><button class="send" type="submit">➤</button></form>' +
    "</div>" +
    '<button class="fab" id="fab" aria-label="Открыть чат с AI-администратором">💬</button>';

  var $ = function (id) { return root.querySelector("#" + id); };
  var panel = $("panel"), msgs = $("msgs"), chips = $("chips"), typing = $("typing");

  function applyConfig() {
    host.style.setProperty("--c", config.color || "#16a34a");
    $("t").textContent = config.title;
    $("st").textContent = config.subtitle;
    $("consentlink").href = config.consent_url || "#";
    addMsg(config.welcome, "bot");
    chips.innerHTML = "";
    (config.quick_replies || []).forEach(function (q) {
      var b = document.createElement("button");
      b.type = "button"; b.className = "chip"; b.textContent = q;
      b.onclick = function () { send(q); };
      chips.appendChild(b);
    });
    if (config.telegram_url) {
      var tg = document.createElement("a");
      tg.href = config.telegram_url; tg.target = "_blank"; tg.rel = "noopener";
      tg.className = "chip"; tg.style.textDecoration = "none"; tg.textContent = "Мы в Telegram";
      chips.appendChild(tg);
    }
  }

  function addMsg(text, who) {
    var d = document.createElement("div");
    d.className = "msg " + who; d.textContent = text;
    msgs.appendChild(d); msgs.scrollTop = msgs.scrollHeight;
    return d;
  }

  function api(path, body) {
    return fetch(API + path, {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body || {})
    }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
  }

  function send(text) {
    if (!text.trim()) return;
    addMsg(text, "user");
    typing.style.display = "block";
    api("/api/chat", { tenant: TENANT, session_id: sessionId, message: text, source: "web" })
      .then(function (res) {
        if (res.session_id) { sessionId = res.session_id; localStorage.setItem("ai_admin_session_" + TENANT, sessionId); }
        addMsg(res.reply || "Не понял вопрос. Попробуйте уточнить или напишите «оператор».", "bot");
        if (res.intent === "lead_request") $("leadform").classList.add("show");
      })
      .catch(function () { addMsg("Сейчас не могу ответить — попробуйте ещё раз через минуту или напишите нам в Telegram.", "bot"); })
      .finally(function () { typing.style.display = "none"; $("input").value = ""; });
  }

  // Публичный мини-API для своего сайта: кнопки могут открывать чат и задавать вопрос.
  window.AIAdminAssistant = {
    open: function () { panel.classList.add("open"); $("input").focus(); },
    close: function () { panel.classList.remove("open"); },
    ask: function (text) { panel.classList.add("open"); send(text); }
  };

  $("fab").onclick = function () { panel.classList.toggle("open"); if (panel.classList.contains("open")) $("input").focus(); };
  $("close").onclick = function () { panel.classList.remove("open"); };
  $("form").onsubmit = function (e) { e.preventDefault(); send($("input").value); };
  $("leadform").onsubmit = function (e) {
    e.preventDefault();
    api("/api/leads", {
      tenant: TENANT, session_id: sessionId,
      name: $("lname").value || null, phone: $("lphone").value,
      consent: $("lconsent").checked, comment: "Заявка с виджета на сайте"
    }).then(function () {
      $("leadform").classList.remove("show");
      addMsg("Спасибо! Заявка передана администратору клуба — он перезвонит и подтвердит время пробного занятия.", "bot");
    }).catch(function () { addMsg("Не удалось отправить заявку. Пожалуйста, укажите телефон сообщением в чат или позвоните в клуб.", "bot"); });
  };

  // Публичная конфигурация тенанта (оформление/тексты). Секретов здесь нет.
  fetch(API + "/api/public/config?tenant=" + encodeURIComponent(TENANT))
    .then(function (r) { return r.ok ? r.json() : null; })
    .then(function (cfg) { if (cfg) config = Object.assign(config, cfg); applyConfig(); })
    .catch(applyConfig);
})();
