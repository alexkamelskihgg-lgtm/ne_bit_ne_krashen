import { cars, vehicles, active } from "../systems/rotation.js";
import friends from "../data/friends.json";
import { ready } from "../systems/friends.js";
import { now, asking } from "../systems/garage.js";
const safe = (t) =>
  String(t)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
const status = {
  available: "Доступно",
  active: "В работе",
  done: "Выполнено",
  failed: "Срок вышел",
  declined: "Отклонено",
};
export function loanInfo(s) {
  const l = s.loan;
  return !l
    ? ""
    : `<p>Базарски Capital · ${l.paid ? "возвращён" : "долг 250 000 ₽ до дня " + l.due} · ${l.settled ? "расчёт завершён" : l.id ? "доля 25% от прибыли при продаже" : "на следующую покупку"}</p>`;
}
function parser(s) {
  if (!s.parser) return "";
  if (s.parser === 1)
    return `<section class="business"><h2>SlayAutoParser v0.0.1</h2><p>Найдено 148 самокатов.<br>TypeError: undefined is not a car.</p>${s.flags.includes("scooter") ? "<article><h3>Самокат Русика · 148 ₽</h3><p>Пробег — один каток. Привод задний, отталкивание левой. Снят с продажи.</p></article>" : '<button class="trade" data-social="scooter">Открыть первый результат</button>'}</section>`;
  const list = cars.filter((c) => active(s, c));
  return `<section class="business"><h2>SlayAutoParser v${s.parser}.0</h2><p>Ориентиры без учёта состояния. Проверяй перед покупкой.</p>${
    list
      .filter((c) => asking(s, c.id) < vehicles[c.id].market || s.parser === 3)
      .map((c) => {
        const id = c.id,
          p = asking(s, id);
        const duplicate = list.some(
          (a) =>
            id !== a.id &&
            s.checks[a.id]?.numbers.some((n) =>
              s.checks[id]?.numbers.includes(n),
            ),
        );
        return `<a class="amount" href="#market/${id}">${c.brand} ${c.model} · ${p.toLocaleString("ru-RU")} ₽${s.mmrDay === s.day ? " · " + (1000 + ((c.year * 13 + c.mileage) % 7000)) + " MMR (шутка)" : ""}<b>${p < vehicles[id].market ? "Ниже ориентира" : ""}${s.parser === 3 ? " · Δ " + (p - c.price) + " ₽" + (s.market[id]?.history.length > 1 ? " · " + s.market[id].history.map((h) => h.price).join(" → ") : "") + (duplicate ? " · совпал номер" : "") + (list.some((a) => a.id !== id && c.model === a.model && c.year === a.year && c.mileage === a.mileage) ? " · совпали модель, год и пробег" : "") : ""}</b></a>`;
      })
      .join("") || "Подходящих предложений нет"
  }</section>`;
}
export function social(s) {
  return `<h1>Друзья</h1>${s.encounters.length ? '<details class="business"><summary>События кампании</summary>' + s.encounters.map((e) => "<p>День " + e.day + " · " + safe(e.title) + "</p>").join("") + "</details>" : ""}${parser(s)}<div class="buddies">${Object.entries(
    friends,
  )
    .map(([id, f]) => {
      const q = s.quests[id],
        chat = s.chats[id];
      return `<section class="business"><div class="person"><span class="face">${f.name[0]}</span><div><h2>${f.name}</h2>${ready(s, id) ? "На связи" : "Сейчас занят"}</div></div><p>${f.bio}</p><b>${f.title} · ${status[q?.status] || "Пока недоступно"}</b><p>${f.service}</p>${q?.status === "active" && !(id === "vov" && s.loan) && !(id === "igor" && s.print) ? "<p><b>Дальше</b> · " + f.steps[q.step - 1] + "</p>" : ""}${q?.deadline ? "До дня " + q.deadline + " · " + f.optional : ""}${id === "vov" ? loanInfo(s) : ""}${id === "igor" && s.print ? "<p>" + { printing: "Осталось " + (s.print.due - now(s)) + " мин", ready: "Заберите в чате", collected: "Установите в гараже", used: "Установлено" }[s.print.stage] + "</p>" : ""}${chat ? `<p>${safe(chat.history.at(-1)?.text || "Печатает…")}</p><a class="trade" href="#chats/${id}">Переписка ${chat.unread || ""}</a>` : ""}</section>`;
    })
    .join("")}</div>`;
}
