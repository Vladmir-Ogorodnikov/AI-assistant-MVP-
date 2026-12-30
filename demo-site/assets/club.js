"use strict";

const menu = document.querySelector(".menu");
const nav = document.getElementById("nav");
function setMenu(open) {
  nav.classList.toggle("open", open);
  menu.setAttribute("aria-expanded", String(open));
}
menu.onclick = () => setMenu(!nav.classList.contains("open"));
document.addEventListener("click", event => {
  if (!menu.contains(event.target)) setMenu(false);
});
document.addEventListener("keydown", event => {
  if (event.key === "Escape" && nav.classList.contains("open")) {
    setMenu(false);
    menu.focus();
  }
});

const trial = "Хочу записаться на пробное занятие";
document.querySelectorAll("[data-trial]").forEach(button => {
  button.onclick = () => window.AIAdminAssistant.ask(trial);
});
document.querySelectorAll("[data-ask]").forEach(button => {
  button.onclick = () => window.AIAdminAssistant.ask(button.dataset.ask);
});
document.querySelectorAll("[data-chat]").forEach(button => {
  button.onclick = () => window.AIAdminAssistant.open();
});

const detail = document.querySelector("dialog");
const directions = {
  gym: {
    description: "Занимайтесь самостоятельно в часы работы клуба. Разовое посещение стоит 800 ₽, абонемент на месяц — 2 900 ₽. Душевые и шкафчики входят в стоимость.",
    action: "Записаться на пробное",
    select: () => window.AIAdminAssistant.ask(trial)
  },
  group: {
    description: "Силовые тренировки, йога и растяжка проходят с понедельника по субботу. Занятия входят в абонемент «Всё включено». С базовым абонементом их можно оплатить отдельно.",
    action: "Посмотреть расписание",
    select: () => { location.hash = "schedule"; }
  },
  trainer: {
    description: "Тренируйтесь один на один с тренером. Время и стоимость индивидуального занятия можно уточнить у администратора.",
    action: "Спросить о тренировках",
    select: () => window.AIAdminAssistant.ask("Есть ли персональные тренировки? Как уточнить стоимость?")
  }
};
document.querySelectorAll("[data-detail]").forEach(button => {
  button.onclick = () => {
    const item = directions[button.dataset.detail];
    detail.querySelector("img").src = button.querySelector("img").src;
    detail.querySelector("h3").textContent = button.querySelector("span").textContent;
    detail.querySelector("p").textContent = item.description;
    detail.querySelector(".btn span").textContent = item.action;
    detail.querySelector(".btn").onclick = () => {
      detail.close();
      item.select();
    };
    detail.showModal();
  };
});
detail.querySelector(".close").onclick = () => detail.close();
detail.onclick = event => {
  if (event.target === detail) detail.close();
};

const terms = document.querySelectorAll("[data-price]");
terms.forEach(term => {
  term.onclick = () => {
    terms.forEach(button => button.setAttribute("aria-pressed", String(button === term)));
    document.getElementById("price").textContent = term.dataset.price + " ₽";
    document.getElementById("basic").dataset.ask = "Что входит в абонемент «Базовый» на " + term.textContent + "?";
  };
});

// Пример недели из backend/kb/fitdemo/schedule.md. Заявка не бронирует время.
const morning = ["07:30", "Утренняя энергия"];
const strength = ["18:00", "Силовой круг"];
const stretch = ["19:30", "Растяжка"];
const yoga = ["18:30", "Йога для начинающих"];
const week = [
  ["Понедельник", "Пн", [morning, strength, stretch]],
  ["Вторник", "Вт", [morning, yoga]],
  ["Среда", "Ср", [morning, strength, stretch]],
  ["Четверг", "Чт", [["12:00", "Обеденный экспресс"], yoga]],
  ["Пятница", "Пт", [morning, ["18:00", "Функциональный тренинг"]]],
  ["Суббота", "Сб", [["11:00", "Вся семья в сборе"], ["12:30", "Растяжка"]]],
  ["Воскресенье", "Вс", []]
];
const days = document.querySelector(".days");
const classes = document.getElementById("classes");
const narrow = matchMedia("(max-width: 960px)");

function showDay(index) {
  const [day, , lessons] = week[index];
  Array.from(days.children).forEach((button, i) => button.setAttribute("aria-pressed", String(index === i)));
  classes.replaceChildren();
  if (!lessons.length) {
    classes.textContent = "В воскресенье групповых занятий нет. Тренажёрный зал открыт с 09:00 до 21:00.";
  }
  for (const [time, name] of lessons) {
    const row = document.createElement("div");
    row.className = "lesson";
    row.innerHTML = '<time></time><span></span><button class="text-btn">На пробное <svg aria-hidden="true"><use href="#arrow"/></svg></button>';
    row.querySelector("time").textContent = time;
    row.querySelector("span").textContent = name;
    const action = row.querySelector("button");
    action.setAttribute("aria-label", "На пробное занятие «" + name + "» в " + time);
    const subject = "«" + name + "». " + day + ", " + time;
    action.onclick = () => window.AIAdminAssistant.ask(trial + " " + subject + ".", subject);
    classes.appendChild(row);
  }
}

week.forEach(([day, short], index) => {
  const button = document.createElement("button");
  button.setAttribute("aria-label", day);
  const resize = () => { button.textContent = narrow.matches ? short : day; };
  narrow.addEventListener("change", resize);
  resize();
  button.onclick = () => showDay(index);
  days.appendChild(button);
});
showDay(0);
