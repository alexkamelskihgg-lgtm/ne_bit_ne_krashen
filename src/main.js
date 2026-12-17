import "./style.css";
import cars from "./data/cars.json";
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
const store = createStore((text) => ($("#notice").textContent = text));
const brands = [...new Set(cars.map((c) => c.brand))].sort();
let filters = { starred: false, sort: "" };

function results() {
  const favorites = store.state.favorites;
  const all = selectCars(cars, { ...filters, starred: false }, favorites);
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
function render() {
  const [route, id] = location.hash.slice(1).split("/");
  const page = Object.hasOwn(sections, route) ? route : "market";
  const s = store.state;
  $("header").innerHTML = header(s);
  $("nav").innerHTML = Object.entries(sections)
    .map(
      ([key, [name, symbol]]) =>
        `<a href="#${key}" ${key === page ? 'aria-current="page"' : ""}>${icon(symbol)}${name}</a>`,
    )
    .join("");
  const car = cars.find((c) => c.id === id);
  if (page !== "market") $("main").innerHTML = other(page, s);
  else if (car) $("main").innerHTML = detail(car, s.favorites.includes(id));
  else showMarket();
  document.title = $("h1").textContent + " — небит.ру";
}
$("main").onclick = (e) => {
  const button = e.target.closest("button");
  if (!button) return;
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
    button.id === "reset" &&
    confirm("Сбросить прогресс и очистить избранное?")
  ) {
    store.reset();
    filters = { starred: false, sort: "" };
    location.hash = "market";
  }
};
window.onhashchange = () => {
  render();
  window.scrollTo(0, 0);
};
render();
