import { cars as catalog, active } from "./systems/rotation.js";
import { social } from "./ui/friends.js";
import {
  garage,
  ownedPage,
  editor,
  buyButton,
  finances,
  dayActions,
  tradeAction,
  setupListing,
} from "./ui/garage.js";
import "./business.css";
import { checklist, inspection } from "./ui/inspection.js";
import { quote } from "./systems/inspection.js";
import "./inspection.css";
import "./style.css";
import { chats, splash, notify, trophies } from "./ui/chat.js";
import "./chat.css";
import { createStore } from "./core/state.js";
import { selectCars } from "./systems/market.js";
import {
  sections,
  icon,
  header,
  market,
  card,
  detail,
  other,
} from "./ui/views.js";

const $ = (q) => document.querySelector(q);
const store = createStore((text) => ($("#notice").textContent = text), notify);
const listings = () =>
  catalog.map((c) => ({ ...c, price: store.state.prices[c.id] ?? c.price }));
const brands = [...new Set(catalog.map((c) => c.brand))].sort();
let filters = { starred: false, sort: "" };

function results() {
  const favorites = store.state.favorites;
  const all = selectCars(
    listings()
      .filter((c) => active(store.state, c))
      .sort((a, b) => (b.from || 1) - (a.from || 1)),
    { ...filters, starred: false },
    favorites,
  );
  const saved = all.filter((c) => favorites.includes(c.id));
  for (const [tab, list] of [
    ["all", all],
    ["saved", saved],
  ]) {
    const button = $("[data-tab=" + tab + "]");
    button.setAttribute("aria-pressed", filters.starred === (tab === "saved"));
    button.querySelector("small").textContent = list.length;
  }
  const shown = filters.starred ? saved : all;
  $(".grid").innerHTML =
    shown.map((c) => card(c, favorites.includes(c.id))).join("") ||
    "<section>" +
      (filters.starred && !favorites.length
        ? "Добавляйте объявления в избранное с помощью сердечка."
        : "По вашим фильтрам ничего не найдено.") +
      "</section>";
}

function showMarket() {
  $("main").innerHTML = market(brands);
  const form = $("form");
  for (const field of form.elements)
    if (field.name) field.value = filters[field.name] ?? "";
  form.oninput = () => {
    Object.assign(filters, Object.fromEntries(new FormData(form)));
    results();
  };
  form.onsubmit = (e) => e.preventDefault();
  form.onreset = () => {
    filters = { starred: filters.starred, sort: filters.sort };
    results();
  };
  $(".sort select").value = filters.sort;
  $(".sort select").onchange = (e) => {
    filters.sort = e.target.value;
    results();
  };
  results();
}
function badge() {
  const count = Object.values(store.state.chats).reduce(
    (n, c) => n + c.unread,
    0,
  );
  const nav = $('nav [href="#chats"]');
  nav.querySelector("i")?.remove();
  if (count) nav.insertAdjacentHTML("beforeend", "<i>" + count + "</i>");
}
function render(navigation = false) {
  const [route, id, screen, key, code] = location.hash.slice(1).split("/");
  const page = Object.hasOwn(sections, route) ? route : "market";
  const car = listings().find((c) => c.id === id);
  const locked = !!(
    store.state.intro ||
    store.state.ending ||
    store.state.finished
  );
  document.body.classList.toggle("locked", locked);
  if (!locked) {
    if (page === "chats" && car) store.dispatch("contact", id);
    if (
      page === "chats" &&
      store.state.chats[id] &&
      Object.values(store.state.chats).some(
        (c) => c.npc === store.state.chats[id].npc && c.unread,
      )
    )
      store.dispatch("read", id);
    if (page === "market" && car && navigation && !screen)
      store.dispatch("open", id);
  }
  const s = store.state;
  $("header").innerHTML = header(s);
  $("nav").innerHTML = Object.entries(sections)
    .map(
      ([key, [name, symbol]]) =>
        `<a href="#${key}" ${key === page ? 'aria-current="page"' : ""}>${icon(symbol)}${name}</a>`,
    )
    .join("");
  badge();
  if (s.finished)
    $("main").innerHTML =
      "<h1>День 30 · Предварительный итог</h1>" +
      finances(s) +
      '<button class="primary" id="reset">Новая кампания</button>';
  else if (locked) $("main").innerHTML = splash(s);
  else if (page === "friends") $("main").innerHTML = social(s);
  else if (page === "chats") {
    const oldLog = $(".history");
    const historyTop = oldLog?.scrollTop ?? 0;
    const reading =
      !navigation &&
      oldLog &&
      oldLog.scrollHeight - oldLog.clientHeight - oldLog.scrollTop > 60;
    const contactsTop = $(".contacts")?.scrollTop ?? 0;
    $("main").innerHTML = chats(s, id);
    if (!navigation) $(".contacts").scrollTop = contactsTop;
    if ($("#negotiation"))
      $("#negotiation").onchange = (e) =>
        (location.hash = "chats/" + e.target.value);
    const log = $(".history");
    if (log) log.scrollTop = reading ? historyTop : log.scrollHeight;
  } else if (
    page === "garage" ||
    (page === "market" && car && s.owned[id] && !screen)
  ) {
    const o = car && s.owned[id];
    $("main").innerHTML = !o
      ? garage(s)
      : screen === "edit" && !o.sold && !o.jobs.length
        ? editor(s, id)
        : ownedPage(s, id) + (o.sold ? "" : checklist(s, car));
    setupListing(s, store.dispatch);
  } else if (page !== "market")
    $("main").innerHTML =
      other(page, s) +
      (page === "profile" ? finances(s) + trophies(store.meta) : "");
  else if (car && !s.owned[id] && !active(s, car))
    $("main").innerHTML =
      "<h1>" +
      (s.market[id]?.status === "sold"
        ? "Машина продана"
        : "Объявление недоступно") +
      '</h1><a href="#market">К рынку</a>';
  else if (car) {
    const view =
      screen === "inspect"
        ? inspection(s, car, key, decodeURIComponentSafe(code))
        : "";
    $("main").innerHTML =
      view ||
      (s.owned[id] ? ownedPage(s, id) : detail(car, s.favorites.includes(id))) +
        checklist(s, car);
    if (!view && !s.owned[id])
      $(".detail dl").insertAdjacentHTML("beforebegin", buyButton(s, id));
    if (navigation && view && key) $("#result")?.scrollIntoView();
  } else showMarket();
  if (!locked && !$("#listing"))
    $("main").insertAdjacentHTML("afterbegin", dayActions(s));
  document.title = $("h1").textContent + " — небит.ру";
}
function decodeURIComponentSafe(code) {
  try {
    return decodeURIComponent(code || "");
  } catch {
    return "";
  }
}
function check({ check: key, code }) {
  const id = location.hash.split("/")[1];
  if (key === "tomorrow") {
    return tradeAction(store, render, "day");
  }
  if (key === "note" || key === "leave") {
    store.dispatch("inspect", id, { key, code });
    if (key === "leave")
      location.hash = (store.state.owned[id] ? "garage/" : "chats/") + id;
    else render();
    return;
  }
  const s = store.state;
  const done = key === "report" ? s.reports[code] : s.checks[id]?.results[key];
  if (!done) {
    const q = quote(s, id, key, code);
    if (q.error) {
      if (q.tomorrow) check({ check: "tomorrow" });
      else alert(q.error);
      return;
    }
    if (!store.dispatch("inspect", id, { key, code })) return;
  }
  const url =
    "#market/" +
    id +
    "/inspect" +
    (key === "travel" ? "" : "/" + key) +
    (code ? "/" + encodeURIComponent(code) : "");
  if (location.hash === url) $("#result")?.scrollIntoView();
  else location.hash = url;
}
$("main").onclick = (e) => {
  const button = e.target.closest("button");
  if (!button) return;
  if (button.dataset.share) {
    if (store.dispatch("share", button.dataset.share))
      location.hash = "chats/holdem";
    return;
  }
  if (button.dataset.social) {
    const kind = button.dataset.social;
    if (!store.dispatch(kind, button.dataset.ref))
      return alert("Проверьте доступность друга и время встречи.");
    if (kind !== "scooter") location.hash = "chats/" + kind;
    render();
    return;
  }
  if (button.dataset.trade)
    return tradeAction(store, render, button.dataset.trade, button.dataset.ref);
  if (button.dataset.reply === "sign")
    return tradeAction(store, render, "sign", button.dataset.chat);
  if (button.dataset.check) return check(button.dataset);
  if (button.id === "start") {
    store.dispatch("start");
    location.hash = "chats/alex";
    render();
    return;
  }
  if (button.dataset.reply) {
    store.dispatch("reply", button.dataset.chat, button.dataset.reply);
    render();
    return;
  }
  const { id, tab } = button.dataset;
  if (tab) {
    filters.starred = tab === "saved";
    results();
  }
  if (id) {
    store.toggle(id);
    if ($(".grid")) results();
    else render();
    $("[data-id=" + id + "]")?.focus({ preventScroll: true });
  }
  if (
    button.id === "restart" ||
    (button.id === "reset" &&
      confirm("Сбросить прогресс и очистить избранное?"))
  ) {
    store.reset();
    filters = { starred: false, sort: "" };
    location.hash = "market";
    render();
  }
};
window.onhashchange = () => {
  window.scrollTo(0, 0);
  render(true);
};
render(true);
function deliver() {
  const s = store.state;
  if (
    !s.finished &&
    !s.ending &&
    Object.values(s.chats).some((c) => c.pending.length)
  ) {
    store.dispatch("tick");
    if (
      location.hash.startsWith("#chats") ||
      store.state.ending ||
      ($("[data-trade=buy]") &&
        s.chats[location.hash.split("/")[1]]?.pending.length)
    )
      render();
    else badge();
  }
  setTimeout(deliver, 550 + Math.random() * 350);
}
setTimeout(deliver, 650);
