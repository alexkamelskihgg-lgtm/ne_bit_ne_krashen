import { ready } from "../systems/friends.js";
import { vehicles } from "../systems/rotation.js";
import { file, quote, tools, zones } from "../systems/inspection.js";
import balance from "../data/balance.json";
import { icon } from "./views.js";
import { ArrowLeft, NotebookPen, CarFront, FileSearch, Bookmark } from "lucide";
const num = (n) => n.toLocaleString("ru-RU");
const money = (n) => num(n) + " ₽";
const safe = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll('"', "&quot;")
    .replaceAll(">", "&gt;");
const clock = (m) =>
  [Math.floor(m / 60), m % 60].map((v) => String(v).padStart(2, "0")).join(":");
const known = (f, k) => Object.hasOwn(f.results, k);
const label = (k) => tools[k] || zones[k];
function action(s, id, key, name, code = "") {
  const f = file(s, id);
  const done = key === "report" ? s.reports[code] : known(f, key);
  const q = quote(s, id, key, code);
  const next = !done && q.tomorrow;
  const info = done
    ? "Смотреть бесплатно"
    : q.error ||
      [
        q.cost ? money(q.cost) : "",
        q.minutes ? q.minutes + " мин" : "Без затрат",
      ]
        .filter(Boolean)
        .join(" · ");
  return `<button class="check" data-check="${key}" data-code="${safe(code)}" ${!done && q.error ? "disabled" : ""}><b>${safe(name)}</b><span>${info}</span></button>${next ? '<button class="tomorrow" data-check="tomorrow">Перейти на следующий день</button>' : ""}`;
}
function graph(title, values, labels = []) {
  const lo = Math.min(...values),
    range = Math.max(...values) - lo || 1;
  const pts = values.map((v, i) => [
    35 + (i * 230) / Math.max(1, values.length - 1),
    81 - (46 * (v - lo)) / range,
  ]);
  return `<div class="plot"><b>${title}</b><svg viewBox="0 0 300 114" role="img" aria-label="${title}: ${values.join(", ")}"><path d="M12 35H288 M12 58H288 M12 81H288" stroke="#e1e4eb"/><polyline points="${pts.join(" ")}" fill="none" stroke="#e92436" stroke-width="2"/>${pts.map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="3" fill="#e92436"/><text x="${x}" y="${y - 10}">${num(values[i])}</text><text x="${x}" y="106" fill="#667080">${safe(labels[i] ?? i * 30 + " с")}</text>`).join("")}</svg></div>`;
}
function rows(items) {
  return (
    "<dl>" +
    Object.entries(items)
      .map(
        ([k, v]) =>
          "<dt>" + safe(k) + "</dt><dd>" + safe(v || "Нет записей") + "</dd>",
      )
      .join("") +
    "</dl>"
  );
}
function report(r, code) {
  return `<h2>небит.Отчёт</h2><p>Игровой номер · ${safe(code)}</p>${graph("Пробег, км", Object.values(r.mileage), Object.keys(r.mileage))}
${rows({ Регистрации: r.registrations.join(" → "), Владельцы: r.owners, ДТП: r.accident, Ограничения: r.restrictions, Розыск: r.wanted, Обслуживание: r.service, "Архив объявлений": r.listing })}
<p>База неполная. Отсутствие записей о ДТП не исключает повреждений. Сверьте номер на кузове.</p>`;
}
function scanner(scan) {
  return `<div class="scanner"><h2>SlayScan</h2><b>● Подключено · симуляция</b></div>
<p>${scan.codes.map(safe).join("<br>") || "Активных ошибок нет"}</p>
${rows({ Температура: scan.temp.at(-1) + " °C", Обороты: scan.rpm.at(-1) + " об/мин", Напряжение: scan.volts.at(-1) + " В", Вентилятор: scan.fan })}
<div class="plots">${graph("Охлаждающая жидкость, °C", scan.temp)}${graph("Частота вращения, об/мин", scan.rpm)}${graph("Бортовая сеть, В", scan.volts)}</div>
<p>${safe(scan.condition || "Показания стабильны.")} Код ошибки указывает направление проверки.</p>`;
}
function papers(f) {
  return `<h2>Документы · игровые образцы</h2><figure class="plate"><figcaption>Снимок маркировки кузова · имитация</figcaption><b>✳ ${safe(f.papers[0][1])} ✳</b></figure>${f.papers.map(([type, id, text]) => `<div class="paper"><b>${safe(type)}</b> · ${safe(id)}<p>${safe(text)}</p></div>`).join("")}`;
}
function note(f, k) {
  const item = f.results[k],
    marked = f.notes.includes(k);
  return `<div class="finding"><div><b>${safe(item.source)}</b><p>${safe(item.text)}</p><span>${safe(item.certainty)} · День ${item.day}, ${clock(item.minute)}</span></div><button data-check="note" data-code="${safe(k)}" aria-pressed="${marked}" aria-label="${marked ? "Открепить" : "Закрепить в блокноте"}">${icon(Bookmark)}</button></div>`;
}
function issues(f) {
  const list = Object.values(f.known || {});
  return list.length
    ? "<h2>Известные неисправности</h2>" +
        list
          .map(
            (d) =>
              `<p>${safe(d.description)} · ${safe(d.severity)} · ${d.cost == null ? "Стоимость неизвестна" : money(d.cost)}</p>`,
          )
          .join("")
    : "";
}
function notebook(s, c) {
  const f = file(s, c.id);
  const keys = Object.keys(f.results).sort(
    (a, b) => Number(f.notes.includes(b)) - Number(f.notes.includes(a)),
  );
  const chat = s.chats[c.id]?.history.filter((m) => !m.out) || [];
  return `<section class="book"><h2>${icon(NotebookPen)} Блокнот проверки</h2>
<p>Записи сохраняются автоматически. Закладка закрепляет запись вверху.</p>
${issues(f)}
${f.numbers
  .filter((code) => Object.hasOwn(s.reports, code))
  .map(
    (code) =>
      `<details><summary>небит.Отчёт · ${safe(code)}</summary>${report(s.reports[code], code)}</details>`,
  )
  .join("")}
${(f.oldScans || []).map((scan) => "<details><summary>SlayScan до ремонта</summary>" + scanner(scan) + "</details>").join("")}
${f.scan ? "<details><summary>Данные SlayScan</summary>" + scanner(f.scan) + "</details>" : ""}
${f.papers ? "<details><summary>Документы и маркировка</summary>" + papers(f) + "</details>" : ""}
${chat.length ? `<details><summary>Из переписки · ${chat.length}</summary>${chat.map((m) => "<p>" + safe(m.text) + (m.document ? " · " + safe(m.document) : "") + "</p>").join("")}</details>` : ""}
${keys.map((k) => note(f, k)).join("") || "<p>Проверок пока нет</p>"}</section>`;
}
export function checklist(s, c) {
  const id = c.id,
    f = file(s, id);
  return `<div class="verify">${s.quests.shar?.status === "active" && !s.owned[id] ? '<button class="trade" data-social="shar" data-ref="' + id + '">Предложить Шарето</button>' : ""}<section><h2>${icon(FileSearch)} Проверка автомобиля</h2>
<p>Владельцев по объявлению: ${c.owners} · Ориентир для исправной машины: ${money(vehicles[id].market)}</p>
<div class="checks">${f.numbers.map((code) => action(s, id, "report", "небит.Отчёт · " + code, code)).join("") || (s.owned[id] ? "" : `<a href="#chats/${id}" class="check"><b>небит.Отчёт</b><span>Запросить номер у продавца →</span></a>`)}
${f.arrived ? `<a href="#market/${id}/inspect" class="check"><b>Открыть осмотр</b><span>Вы на месте →</span></a>` : f.results.appointment ? action(s, id, "travel", "Поехать на осмотр") : `<a href="#chats/${id}" class="check"><b>Личный осмотр</b><span>Договориться в чате →</span></a>`}</div></section>${notebook(s, c)}</div>`;
}
const positions = {
  front: [50, 8],
  engine: [50, 24],
  left: [21, 48],
  right: [79, 48],
  cabin: [50, 49],
  trunk: [50, 77],
  rear: [50, 92],
  wheels: [81, 23],
  docs: [20, 70],
};
function diagram(f) {
  return `<div class="scheme"><svg viewBox="0 0 300 420" aria-hidden="true">
<g fill="#45505f"><rect x="57" y="66" width="22" height="66" rx="6"/><rect x="221" y="66" width="22" height="66" rx="6"/><rect x="57" y="284" width="22" height="66" rx="6"/><rect x="221" y="284" width="22" height="66" rx="6"/></g>
<g stroke="#8995a5" stroke-width="2" fill="#e3e8ee"><path d="M68 85Q68 16 110 12Q150 5 190 12Q232 16 232 85V350Q232 400 202 405Q150 413 98 405Q68 400 68 350Z"/>
<path d="M84 115L90 46Q150 23 210 46L216 115M83 325L88 370Q150 384 212 370L217 325M68 215H232M69 145Q38 149 46 165L69 159M231 145Q262 149 254 165L231 159" fill="none"/>
<path fill="#9aafc3" d="M85 130Q150 106 215 130L204 170Q150 157 96 170ZM86 308L97 269H203L214 308Q150 328 86 308ZM81 158L90 179V263L81 285ZM219 158L210 179V263L219 285Z"/>
<path d="M77 64L84 41L112 32L105 53ZM223 64L216 41L188 32L195 53Z" fill="white"/><path d="M80 370L107 383V393L83 386ZM220 370L193 383V393L217 386Z" fill="#b3bfcd"/></g></svg>
${Object.entries(positions)
  .map(
    ([k, [x, y]], i) =>
      `<button title="${zones[k]}" aria-label="${zones[k]}" style="left:${x}%;top:${y}%" data-check="${k}" ${known(f, k) ? 'class="done"' : ""}>${i + 1}</button>`,
  )
  .join("")}</div>`;
}
export function inspection(s, c, key, code) {
  const id = c.id,
    f = file(s, id);
  if (s.owned[id]?.sold) return "";
  const back = `<a class="back" href="#market/${id}">${icon(ArrowLeft)} ${c.brand} ${c.model}</a>`;
  if (key === "report" && f.numbers.includes(code) && s.reports[code])
    return (
      back +
      `<h1>История автомобиля</h1><section class="verify">${report(s.reports[code], code)}</section>`
    );
  if (!f.arrived) return "";
  const selected = known(f, key) && label(key);
  return `${back}<div class="verify"><h1>Осмотр автомобиля</h1>${["done", "active"].includes(s.quests.dan?.status) && ready(s, "dan") && !s.owned[id] && !f.results.dan ? '<button class="trade" data-social="dan" data-ref="' + id + '">Позвать Данича · 30 мин, до 18:00</button>' : ""}${s.owned[id]?.repairs.length ? "<p>Сохранённые результаты отражают состояние на дату проверки. Выполненные работы указаны в гараже.</p>" : ""}
<section class="inspect"><div><h2>${icon(CarFront)} Визуальный осмотр</h2><p>Выберите зону · ${balance.visual} мин за первую проверку</p>${diagram(f)}</div>
<div class="checks">${Object.keys(positions)
    .map((k, i) => action(s, id, k, i + 1 + ". " + zones[k]))
    .join("")}</div></section>
<section><h2>Инструменты</h2><div class="checks">${Object.keys(tools)
    .filter((k) => k !== "docs")
    .map((k) => action(s, id, k, tools[k]))
    .join("")}</div></section>
${selected ? `<section id="result">${key === "scan" ? scanner(f.scan) : key === "docs" ? papers(f) : ""}${note(f, key)}${key === "service" ? issues(f) : ""}${key === "paint" ? "<p>Замеры на стальных панелях. Толстый слой может означать перекраску, но сам по себе не доказывает ДТП.</p>" : ""}</section>` : ""}
<button class="primary" data-check="leave">${s.owned[id] ? "Вернуться в гараж" : "Завершить осмотр и вернуться в чат"}</button>
${notebook(s, c)}</div>`;
}
