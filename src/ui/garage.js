import { loanInfo } from "./friends.js";
import {
  car,
  equity,
  asking,
  purchaseError,
  disclosed,
  risk,
  known,
  work,
  costs,
  valuation,
  now,
  stats,
  sum,
  span,
} from "../systems/garage.js";
import { buyerName } from "../systems/sales.js";
import balance from "../data/balance.json";
import templates from "../data/listings.json";
import game from "../data/game.json";
import { photo } from "./views.js";

const money = (n) => n.toLocaleString("ru-RU") + " ₽";
const safe = (t) =>
  String(t)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const title = (id) => car(id).brand + " " + car(id).model + ", " + car(id).year;
const time = (m) =>
  [Math.floor(m / 60), m % 60].map((x) => String(x).padStart(2, "0")).join(":");
const duration = (m) =>
  [
    Math.floor(m / span) ? Math.floor(m / span) + " дн." : "",
    Math.floor((m % span) / 60) ? Math.floor((m % span) / 60) + " ч" : "",
    m % 60 ? (m % 60) + " мин" : "",
  ]
    .join(" ")
    .trim();
const line = (key, value) =>
  `<div class="amount"><span>${key}</span><b>${value}</b></div>`;
const button = (key, text, id = "", disabled = false) =>
  `<button class="trade" data-trade="${key}" data-ref="${id}" ${disabled ? "disabled" : ""}>${text}</button>`;
const range = (s, id) =>
  [1 - balance.spread, 1 + balance.spread]
    .map((n) => money(Math.round((valuation(s, id) * n) / 1000) * 1000))
    .join(" – ");
const contact = (s, k) =>
  `<a class="trade" href="#chats/${k}">${buyerName(k, s)} · ${s.chats[k].closed ? "Завершено" : s.chats[k].buyer.stage === "agreed" ? "Договорились" : "Открыть чат"}</a>`;
const status = (s, o) =>
  o.sold
    ? "Продан"
    : o.jobs.length
      ? "В ремонте"
      : !o.ad
        ? "В гараже"
        : o.contacts.some((k) => !s.chats[k].closed)
          ? "Ожидает покупателя"
          : "Выставлен на продажу";
export function buyButton(s, id) {
  const error = purchaseError(s, id);
  return (
    button("buy", "Купить · " + money(asking(s, id)), id, !!error) +
    (error ? "<p>" + error + "</p>" : "")
  );
}
function purchase(s, id) {
  const f = s.checks[id],
    price = asking(s, id);
  const defects = Object.values(f?.known || {}).map((d) => safe(d.description));
  for (const d of disclosed(s, id))
    if (!f?.known?.[d.id]) defects.push(safe(d.description));
  if (f?.scan?.codes.length) defects.push(...f.scan.codes.map(safe));
  if (f?.results.rollback) defects.push(safe(f.results.rollback.text));
  if (f?.results.crash) defects.push(safe(f.results.crash.text));
  return `<h2>${title(id)}</h2>${line("Цена покупки", money(price))}${line("Останется", money(s.cash - price))}<p>Известные недостатки · ${defects.join(", ") || "Нет подтверждённых сведений"}</p><p>Юридические риски · ${risk(s, id).map(safe).join(" · ") || "Ограничения не выявлены или не проверены"}</p><p>Оформление займёт 1 час. Часть неисправностей может быть скрыта.</p>`;
}
function summary(s) {
  const ledger = s.ledger.filter((x) => x.day === s.day);
  const pending = Object.entries(s.chats).filter(
    ([, c]) => c.buyer && !c.closed,
  );
  return `<h2>День ${s.day} · сводка</h2>${line("Изменение баланса", money(sum(ledger, (x) => x.amount)))}${[
    "buy",
    "sale",
  ]
    .map((t, i) =>
      line(
        i ? "Продано" : "Куплено",
        ledger
          .filter((x) => x.type === t)
          .map((x) => car(x.vehicle).model)
          .join(", ") || "—",
      ),
    )
    .join("")}${line(
    "В ремонте",
    s.garage
      .filter((id) => s.owned[id].jobs.length)
      .map(title)
      .join(", ") || "—",
  )}${line(
    "На продаже",
    s.garage
      .filter((id) => s.owned[id].ad)
      .map(title)
      .join(", ") || "—",
  )}${line("Открытые переговоры", pending.map(([key, c]) => buyerName(key, s) + " · " + car(c.buyer.id).model + (c.buyer.stage === "agreed" ? " (договорились)" : "")).join(", ") || "—")}<p>Предложения с ограниченным сроком могут истечь.</p>`;
}
function breakdown(price, c) {
  return (
    line("Цена продажи", money(price)) +
    line("Покупка", money(c.price)) +
    line("Проверки", money(c.checks)) +
    line("Ремонт", money(c.repairs)) +
    line("Прочие расходы", money(c.other)) +
    line("Итог сделки", money(price - c.total))
  );
}
function summaryCar(s, id) {
  const o = s.owned[id],
    c = costs(s, id);
  return `<div class="asset">${photo(car(id))}<div><small>${status(s, o)} · День покупки ${o.purchase.day}</small><h2>${title(id)}</h2><p>${car(id).mileage.toLocaleString("ru-RU")} км · ${car(id).engine} л · ${car(id).transmission}</p>${line("Покупка", money(c.price))}${line("Вложено всего", money(c.total))}${o.sold ? line("Итог сделки", money(o.sold.profit)) : line("Оценка", range(s, id))}</div></div>`;
}
export function garage(s) {
  const fee = balance.garage[s.capacity];
  const sold = Object.values(s.owned).filter((o) => o.sold);
  return `<h1>Гараж</h1><section class="business"><div class="row"><h2>Занято мест · ${s.garage.length} из ${s.capacity}</h2>${fee ? button("expand", "До " + (s.capacity + 2) + " мест · " + money(fee), s.capacity, s.cash < fee) : ""}</div>${s.garage.map((id) => `<a href="#garage/${id}">${summaryCar(s, id)}</a>`).join("") || '<p>Свободные места ждут первой покупки.</p><a class="primary" href="#market">Перейти на рынок</a>'}</section>${sold.length ? `<section class="business"><h2>История продаж</h2>${sold.map((o) => `<a href="#garage/${o.id}">${summaryCar(s, o.id)}</a>`).join("")}</section>` : ""}`;
}
function jobControls(s, o) {
  return (
    known(s, o.id)
      .map((d) => {
        const job = o.jobs.find((j) => j.issue === d.id);
        return `<div class="repair"><b>${safe(d.description)}</b><p>${d.severity}</p>${
          job
            ? "До завершения с учётом очереди · " + duration(job.due - now(s))
            : o.ad
              ? "Снимите объявление для ремонта"
              : ["self", "service", "dima", "printed"]
                  .map((method) => {
                    const spec = work(d, method, s, o.id);
                    if (!spec) return "";
                    const reason =
                      spec.cost > s.cash
                        ? "Не хватает денег"
                        : method !== "service" && o.jobs.length
                          ? "Машина в сервисе"
                          : method !== "service" &&
                              s.minute + spec.minutes > game.end
                            ? "Не хватит времени"
                            : (o.jobs.at(-1)?.due ?? now(s)) + spec.minutes >
                                span * game.days
                              ? "Не успеть до финала"
                              : "";
                    return button(
                      method,
                      methodName(method) +
                        " · " +
                        money(spec.cost) +
                        " · " +
                        duration(spec.minutes) +
                        (reason ? " · " + reason : ""),
                      d.id,
                      !!reason,
                    );
                  })
                  .join("")
        }</div>`;
      })
      .join("") || "<p>Нет известных неисправностей для ремонта.</p>"
  );
}
export function ownedPage(s, id, editing) {
  const o = s.owned[id];
  return `<a class="back" href="#garage">← Все автомобили</a><h1>${title(id)}</h1><section class="business">${summaryCar(s, id)}${o.sold ? breakdown(o.sold.price, o.sold.expenses) : `<div class="toolbar"><a class="trade" href="#market/${id}/inspect">Осмотр и диагностика</a>${o.jobs.length ? "" : `<a class="primary" href="#garage/${id}/edit">${o.ad ? "Изменить объявление" : "Выставить на продажу"}</a>`}${o.ad ? button("withdraw", "Снять с продажи", id) : ""}</div>`}</section>
${
  o.ad
    ? `<section class="business"><h2>На продаже · ${money(o.ad.price)}</h2><p>${safe(o.ad.text)}</p><p>${o.ad.negotiable ? "Торг уместен" : "Без торга"} · ${
        known(s, id)
          .filter((d) => o.ad.disclosed.includes(d.id))
          .map((d) => d.description)
          .join(", ") || "Недостатки не указаны"
      }</p><p>Покупатели напишут в игровое время. Нет откликов? Попробуйте снизить цену или запросите срочный выкуп со скидкой.</p>${button("quick", "Запросить выкуп", id, o.quickDay === s.day)}${button("wait", "Подождать 2 ч", 120, s.minute + 120 > game.end)}</section>`
    : ""
}
${
  o.contacts.length
    ? '<section class="business"><h2>Покупатели</h2>' +
      o.contacts
        .slice()
        .reverse()
        .map((k) => contact(s, k))
        .join("") +
      "</section>"
    : ""
}
<section class="business"><h2>Ремонт</h2>${o.sold ? "" : jobControls(s, o)}${o.repairs.map((j) => line(j.description + " · " + methodName(j.method), money(j.cost))).join("")}</section>`;
}
export function editor(s, id) {
  const o = s.owned[id],
    a = o.ad;
  return `<a class="back" href="#garage/${id}">← Вернуться в гараж</a><h1>Моё объявление</h1><section class="business">${summaryCar(s, id)}<form id="listing">
 <label>Цена, ₽<input required type="number" min="1" max="100000000" name="price" value="${a?.price ?? valuation(s, id)}"></label>
 <label>Заявленное состояние<select name="template">${Object.keys(templates)
   .map(
     (t, i) =>
       `<option value="${t}" ${t === a?.template ? "selected" : ""}>${["Честное и подробное", "Краткое нейтральное", "Вложений не требует", "Не бит, не крашен"][i]}</option>`,
   )
   .join("")}</select></label>
 <label>Описание<textarea maxlength="1200" name="text" required>${safe(a?.text ?? templates.full)}</textarea></label>
 <p>Покупатели учитывают выбранное состояние и отмеченные недостатки. Текст можно менять свободно.</p>
 <b>Указать недостатки</b>${
   known(s, id)
     .map(
       (d) =>
         `<label><input type="checkbox" name="disclosed" value="${d.id}" ${!a || a.disclosed.includes(d.id) ? "checked" : ""}> ${d.description}</label>`,
     )
     .join("") || "Подтверждённых дефектов нет"
 }
 <p>Выполненный ремонт · ${o.repairs.map((j) => j.description).join(", ") || "нет записей"}</p>
 <label><input type="checkbox" name="negotiable" ${!a || a.negotiable ? "checked" : ""}> Возможен торг</label>
 ${a ? "<p>Изменения закроют прежние переговоры. Срыв согласованной сделки снизит репутацию.</p>" : ""}
 <button class="primary">Опубликовать бесплатно</button></form></section>`;
}
export function finances(s) {
  const r = stats(s),
    deal = (d) => (d ? car(d.id).model + " · " + money(d.profit) : "—");
  return `<section class="business"><h2>Финансы кампании</h2>${loanInfo(s)}${line("Свободные деньги", money(s.cash))}${line("Собственный капитал", money(equity(s)))}${line("Оценка имущества", money(r.assets))}${line("Куплено / продано", Object.keys(s.owned).length + " / " + r.sales.length)}${line("Все расходы", money(r.expenses))}${line("Выручка", money(r.revenue))}${line("Прибыль по закрытым сделкам", money(r.profit))}${line("Лучшая сделка", deal(r.best))}${line("Самый большой убыток", deal(r.worst))}${line("Завершено ремонтов", r.repairs)}${line("Успешные / сорванные сделки", r.sales.length + " / " + s.failed)}
 <details><summary>Журнал операций · ${s.ledger.length}</summary>${s.ledger
   .slice()
   .reverse()
   .map((x) =>
     line(
       "День " +
         x.day +
         ", " +
         time(x.minute) +
         " · " +
         safe(x.description) +
         (x.vehicle ? " · " + car(x.vehicle).model : ""),
       money(x.amount) + " / остаток " + money(x.balance),
     ),
   )
   .join("")}</details></section>`;
}
export function dayActions(s) {
  return `<div class="daybar">${button("wait", "Пропустить 1 ч", 60, s.minute + 60 > game.end)}${button("day", s.day === game.days ? "Подвести итог" : "Завершить день")}</div>`;
}
export function setupListing(s, dispatch) {
  const form = document.querySelector("#listing");
  if (!form) return;
  const id = location.hash.split("/")[1];
  form.elements.template.onchange = (e) =>
    (form.elements.text.value = templates[e.target.value]);
  form.onsubmit = (e) => {
    e.preventDefault();
    const data = new FormData(form);
    if (
      dispatch("list", id, {
        price: Number(data.get("price")),
        text: data.get("text"),
        template: data.get("template"),
        negotiable: data.has("negotiable"),
        disclosed: data.getAll("disclosed"),
      })
    )
      location.hash = "garage/" + id;
  };
}
export function tradeAction(store, render, key, ref) {
  const s = store.state;
  const id = location.hash.split("/")[1];
  function apply(type, target, value, route) {
    if (!store.dispatch(type, target, value))
      return alert(
        "Действие больше недоступно. Проверьте время, средства и статус машины.",
      );
    if (route) location.hash = route;
    render();
  }
  if (key === "quick") return apply("quick", ref);
  if (key === "wait") return apply("wait", Number(ref));
  let html, go;
  if (key === "day") {
    html = summary(s);
    go = () =>
      apply(s.day === game.days ? "finish" : "nextDay", null, null, "garage");
  } else if (key === "buy") {
    html = purchase(s, ref);
    go = () => apply("buy", ref, asking(s, ref), "garage/" + ref);
  } else if (key === "expand") {
    html =
      "<h2>Расширить гараж?</h2>" +
      line("Стоимость", money(balance.garage[ref]));
    go = () => apply("expand", Number(ref));
  } else if (key === "withdraw") {
    html =
      "<h2>Снять объявление?</h2><p>Согласованные сделки будут сорваны. Это снизит репутацию.</p>";
    go = () => apply("withdraw", ref);
  } else if (key === "sign") {
    const b = s.chats[ref].buyer;
    html =
      "<h2>" +
      title(b.id) +
      "</h2><p>Оформление займёт 1 час.</p>" +
      breakdown(b.offer, costs(s, b.id)) +
      (s.loan?.id === b.id
        ? "<p>Доля Вовчика из этой прибыли: " +
          money(
            Math.floor(
              Math.max(0, b.offer - costs(s, b.id).total) * s.loan.rate,
            ),
          ) +
          "</p>"
        : "");
    if (s.minute + balance.sale > game.end)
      html += "<p>Не хватит времени. Завершите рабочий день.</p>";
    else go = () => apply("sell", ref, b.offer, "garage/" + b.id);
  } else {
    const d = known(s, id).find((d) => d.id === ref);
    const spec = work(d, key, s, id);
    html =
      "<h2>" +
      d.description +
      "</h2>" +
      line(methodName(key), duration(spec.minutes)) +
      line("Списать сейчас", money(spec.cost));
    go = () => apply("order", id, { method: key, issue: ref });
  }
  const dialog = document.createElement("dialog");
  dialog.className = "business";
  dialog.innerHTML =
    html +
    '<div class="toolbar"><button class="trade">Отмена</button>' +
    (go ? '<button class="primary">Подтвердить</button>' : "") +
    "</div>";
  dialog.querySelector(".trade").onclick = () => dialog.close();
  if (go)
    dialog.querySelector(".primary").onclick = () => {
      dialog.close();
      go();
    };
  dialog.onclose = () => dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
}

function methodName(key) {
  return {
    self: "Самому",
    service: "Сервис",
    dima: "С Димоном",
    printed: "Деталь Игоря",
  }[key];
}
