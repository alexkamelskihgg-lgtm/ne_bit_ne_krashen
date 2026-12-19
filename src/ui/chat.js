import { title, members } from "../systems/group.js";
import { cars } from "../systems/rotation.js";
import { conversations } from "../systems/contacts.js";
import friends from "../data/friends.json";
import { now, span } from "../systems/garage.js";
import { buyerName } from "../systems/sales.js";
import story from "../data/story.json";
import game from "../data/game.json";
import { options } from "../systems/story.js";
import { icon, photo } from "./views.js";
import {
  ArrowLeft,
  ArrowUpRight,
  MessageCircle,
  LockKeyhole,
  FileText,
} from "lucide";
const car = (id) => cars.find((c) => c.id === id);
const name = (id, s) =>
  id === "holdem"
    ? title
    : friends[id]?.name ||
      story.names[id] ||
      car(id)?.seller ||
      buyerName(id, s);
function contactName(id, s) {
  const label = name(id, s);
  const npc = s.chats[id].npc;
  return Object.values(s.people).some((p) => p.name === label && p.npc !== npc)
    ? label + " · №" + String(npc).padStart(4, "0")
    : label;
}
const face = (id, s) =>
  id === "holdem"
    ? `<img class="face holdem" alt="" src="${import.meta.env.BASE_URL}assets/holdem.webp">`
    : `<span class="face ${car(id) ? "seller" : "friend"}">${name(id, s)[0]}</span>`;
const time = (m) =>
  [Math.floor(m.minute / 60), m.minute % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
const escape = (t) =>
  String(t)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
export function splash(s) {
  const data = story.endings[s.ending];
  const i = story.intro;
  return `<section class="splash">${data ? `<b>СЕКРЕТНАЯ КОНЦОВКА №${s.ending}</b><h1>«${data.title}»</h1><p>${data.description}</p><div class="summary">Итоговый капитал: ${s.cash.toLocaleString("ru-RU")} ₽<br>${data.stats.join("<br>")}</div><p>${data.quote}</p><button class="primary" id="restart">Начать новую кампанию</button>` : `<b>${i.place}</b><h1>${i.title}</h1>${i.lines.map((l) => "<p>" + l + "</p>").join("")}<button class="primary" id="start">${icon(MessageCircle)} Открыть сообщения</button>`}</section>`;
}
export function trophies(meta) {
  return `<section><h2>Достижения · ${meta.achievements.length} из ${story.achievements.length}</h2>${story.achievements
    .map((a) => {
      const got = meta.achievements.includes(a.id);
      return `<div class="award">${got ? a.icon : icon(LockKeyhole)}<div>${!got && a.secret ? "Секретное достижение" : "<b>" + a.title + "</b><p>" + a.description + "</p>"}</div></div>`;
    })
    .join("")}<h2>Открытые концовки</h2>${
    Object.entries(story.endings)
      .filter(([id]) => meta.endings.includes(id))
      .map(([, entry]) => entry.title)
      .filter(Boolean)
      .join(", ") || "Пока нет"
  }</section>`;
}
function message(m, history) {
  const sender = members[m.sender];
  const quoted = history[m.quote];
  const by = sender
    ? `<b class="by"><span class="face">${sender[0]}</span>${sender}</b>`
    : "";
  const quote = quoted
    ? `<blockquote>${members[quoted.sender]} · ${escape(quoted.text)}</blockquote>`
    : "";
  const attachment = car(m.photo);
  return `<div class="bubble ${m.out ? "out" : ""}">${by}${quote}${escape(m.text)}${attachment ? photo(attachment) : ""}${m.document ? `<details><summary>${icon(FileText)} Документ</summary>${escape(m.document)}</details>` : ""}${m.link === "market" || car(m.link) ? `<a href="#market${car(m.link) ? "/" + m.link : ""}">Открыть ${icon(ArrowUpRight)}</a>` : ""}<time title="День ${m.day}">${time(m)}</time></div>`;
}
function thread(s, id, g) {
  const label = (k) => {
    const c = s.chats[k],
      a = car(c.buyer?.id ?? k);
    return a
      ? (c.buyer ? "Продажа" : "Покупка") +
          " · " +
          a.brand +
          " " +
          a.model +
          " · " +
          a.year +
          " · " +
          (c.buyer ? "№" + k.split("-").at(-1) : a.seller)
      : "";
  };
  let previous, day;
  const history = g.messages
    .map(({ key, m }) => {
      const head =
        previous !== key && label(key)
          ? '<a class="topic" href="#chats/' + key + '">' + label(key) + "</a>"
          : "";
      previous = key;
      const divider =
        key === "holdem" && day !== m.day
          ? `<span class="topic">День ${m.day}</span>`
          : "";
      day = m.day;
      return divider + head + message(m, s.chats[key].history);
    })
    .join("");
  const tabs =
    g.sessions.length > 1
      ? '<select aria-label="Переговоры" id="negotiation">' +
        g.sessions
          .map(
            (k) =>
              '<option value="' +
              k +
              '" ' +
              (k === id ? "selected" : "") +
              ">" +
              label(k) +
              (s.chats[k].closed ? " · закрыто" : "") +
              "</option>",
          )
          .join("") +
        "</select>"
      : "";

  const c = s.chats[id],
    auto = car(c.buyer?.id ?? id);
  const choices = options(s, id);
  const remaining = c.buyer && !c.closed ? c.buyer.expires - now(s) : 0;
  const deadline =
    remaining > 0
      ? `<p>Предложение действует ещё ${Math.floor(remaining / span)} дн. ${Math.floor((remaining % span) / 60)} ч ${remaining % 60} мин</p>`
      : "";

  const charge = auto && !c.buyer && c.paidDay !== s.day;
  const blocked = charge && s.minute + 15 > game.end;
  return `<div class="thread"><div class="person"><a aria-label="Все чаты" href="#chats">${icon(ArrowLeft)}</a>${face(id, s)}<div><b>${contactName(id, s)}</b>${tabs}${auto ? `<a href="#market/${auto.id}">${auto.brand} ${auto.model} · ${(s.owned[auto.id]?.ad?.price ?? s.prices[auto.id] ?? auto.price).toLocaleString("ru-RU")} ₽</a>` : ""}</div></div>
<div class="history" role="log">${history}${c.pending.length ? "<p>Печатает…</p>" : ""}</div>
${c.pending.length ? "" : `<div class="choices">${deadline}${choices.length ? (blocked ? "Недостаточно времени до конца дня." + (s.day < game.days ? '<button data-check="tomorrow">Перейти на следующий день</button>' : "") : (charge ? "<p>Первый вопрос займёт 15 минут</p>" : "") + choices.map((o) => `<button data-reply="${o.id}" data-chat="${id}">${o.text}</button>`).join("")) : id === "holdem" ? "8 участников" : "Разговор завершён"}</div>`}</div>`;
}
export function chats(s, id) {
  const active = Object.hasOwn(s.chats, id);
  const groups = conversations(s);
  const current = groups.find((g) => g.sessions.includes(id));
  const list = groups
    .map((g) => {
      const key = g.key,
        c = { ...s.chats[key], unread: g.unread };
      const last = c.history.at(-1);
      return `<a class="contact ${g === current ? "active" : ""}" href="#chats/${key}">${face(key, s)}<div><b>${contactName(key, s)}</b><p>${c.pending.length ? "Печатает…" : (last?.out ? "Вы: " : last?.sender ? members[last.sender] + ": " : "") + escape(last?.text ?? "")}</p></div><div>${last ? time(last) : ""}${c.unread ? `<i>${c.unread}</i>` : ""}</div></a>`;
    })
    .join("");
  return `<h1>Чаты</h1><section class="messenger ${active ? "opened" : ""}"><div class="contacts">${list}</div>${active ? thread(s, id, current) : "<p>Выберите переписку</p>"}</section>`;
}
let timer;
export function notify(a) {
  let toast = document.querySelector(".toast");
  if (!toast) {
    toast = document.createElement("div");
    toast.className = "toast";
    toast.role = "status";
    document.body.append(toast);
  }
  toast.textContent =
    a.icon + (a.info ? " " : " Достижение получено · ") + a.title;
  clearTimeout(timer);
  timer = setTimeout(() => toast.remove(), 3600);
}
