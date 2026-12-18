import {
  createElement,
  CarFront,
  MessageCircle,
  Warehouse,
  Users,
  UserRound,
  Wallet,
  CalendarDays,
  Clock3,
  Heart,
  MapPin,
  RotateCcw,
  ArrowDownUp,
  ArrowLeft,
  ChevronDown,
} from "lucide";
import game from "../data/game.json";
export const sections = {
  market: ["Рынок", CarFront],
  chats: ["Чаты", MessageCircle, "Здесь появятся переписки с продавцами."],
  garage: ["Гараж", Warehouse, "Купленных автомобилей пока нет."],
  friends: ["Друзья", Users],
  profile: ["Профиль", UserRound],
};
export const icon = (i) => createElement(i).outerHTML;
const num = (n) => n.toLocaleString("ru-RU");
const money = (n) => num(n) + " ₽";
export function header(s) {
  const time = [Math.floor(s.minute / 60), s.minute % 60]
    .map((n) => String(n).padStart(2, "0"))
    .join(":");
  return `<a class="brand" href="#market"><img src="./mark.svg" alt="">небит<span>.ру</span></a><div class="stats"><b>${icon(Wallet)}${money(s.cash)}</b><span>${icon(CalendarDays)}День ${s.day} из ${game.days}</span><span>${icon(Clock3)}${time}</span></div><a class="avatar" href="#profile" aria-label="Профиль игрока">W</a>`;
}
export function market(brands) {
  return `<div class="row heading"><h1>Авторынок</h1><span>${icon(MapPin)} Санкт-Петербург и область</span></div>
<form><label>Марка<select name="brand"><option value="">Все марки</option>${brands.map((b) => "<option>" + b + "</option>").join("")}</select>${icon(ChevronDown)}</label>
<label>Цена от, ₽<input name="min" placeholder="От" type="number" min="0" inputmode="numeric"></label>
<label>Цена до, ₽<input name="max" placeholder="До" type="number" min="0" inputmode="numeric"></label>
<label>Пробег до, км<input name="mileage" placeholder="До" type="number" min="0" inputmode="numeric"></label>
<button type="reset">${icon(RotateCcw)} Сбросить</button></form>
<div class="row tabs"><button data-tab="all">Все объявления <small></small></button><button data-tab="saved">${icon(Heart)} Избранное <small></small></button><label class="sort">${icon(ArrowDownUp)}<select aria-label="Сортировка"><option value="">По умолчанию</option><option value="cheap">Сначала дешевле</option><option value="expensive">Сначала дороже</option><option value="mileage">По пробегу</option></select></label></div><div class="grid"></div>`;
}
const title = (c) => c.brand + " " + c.model + ", " + c.year;
import { illustration } from "./illustration.js";
export const photo = (c) =>
  c.photo >= 100
    ? illustration(c)
    : `<div class="photo" role="img" aria-label="${title(c)}" style="--x:${(c.photo % 3) * 50}%;--y:${Math.floor(c.photo / 3) * 100}%"></div>`;
const like = (c, on, detail = false) => {
  const label = on ? "Убрать из избранного" : "В избранное";
  return `<button class="like" data-id="${c.id}" aria-pressed="${on}" aria-label="${label}: ${title(c)}">${icon(Heart)}${detail ? label : ""}</button>`;
};
export function card(c, on) {
  return `<article><a href="#market/${c.id}">${photo(c)}<div class="copy"><strong>${money(c.price)}</strong><h2>${title(c)}</h2><p>${c.engine} л · ${c.transmission} · ${num(c.mileage)} км</p><footer>${icon(MapPin)}${c.city}</footer></div></a>${like(c, on)}</article>`;
}
export function detail(c, on) {
  return `<a class="back" href="#market">${icon(ArrowLeft)} К объявлениям</a><h1>${title(c)}</h1><section class="detail">${photo(c)}<div><strong>${money(c.price)}</strong><p>${c.city}</p>${like(c, on, true)}<a class="primary" href="#chats/${c.id}">Написать продавцу</a><dl>${Object.entries(
    {
      Поколение: c.generation,
      ...(c.right ? { Руль: "Правый" } : {}),
      Кузов: c.body,
      ...(c.color ? { Цвет: c.color } : {}),
      Пробег: num(c.mileage) + " км",
      Двигатель: c.engine + " л, бензин",
      Коробка: c.transmission,
    },
  )
    .map(([k, v]) => "<dt>" + k + "</dt><dd>" + v + "</dd>")
    .join(
      "",
    )}</dl></div><div><h2>Описание продавца · ${c.seller}</h2><p>${c.description}</p></div></section>`;
}
export function other(page, s) {
  const [name, symbol, message] = sections[page];
  return `<h1>${name}</h1><section>${page === "profile" ? `<h2>${game.name} · ${game.nickname}</h2><p>Репутация: ${s.reputation} из 100</p><p>Мест в гараже: ${s.capacity}</p><button id="reset">Сбросить прогресс</button>` : `${icon(symbol)}<p>${message}</p>${page === "garage" ? "Занято мест: " + s.garage.length + " из " + s.capacity : ""}`}</section>`;
}
