import { reports, vehicles } from "./rotation.js";
import { candidate, profile, talk, phrase } from "./people.js";
import { fact } from "./inspection.js";
import buyers from "../data/buyers.json" with { type: "json" };
import templates from "../data/listings.json" with { type: "json" };
import balance from "../data/balance.json" with { type: "json" };
import game from "../data/game.json" with { type: "json" };
import {
  car,
  known,
  serious,
  wear,
  reveal,
  now,
  span,
  stamp,
  valuation,
  pay,
  costs,
  unlock,
} from "./garage.js";

export const buyerName = (key, s) =>
  s?.chats[key]?.person?.name || buyers[Number(key.split("-")[1])]?.name;
const rub = (n) => n.toLocaleString("ru-RU") + " ₽";
const reputation = (s, n) =>
  (s.reputation = Math.max(0, Math.min(100, s.reputation + n)));
function incoming(s, chat, text) {
  chat.history.push({ text, ...stamp(s), out: false });
  chat.order = ++s.serial;
  chat.unread++;
}
function close(s, chat, text, failed = true) {
  if (chat.closed) return;
  chat.closed = true;
  if (failed) s.failed++;
  incoming(s, chat, text);
}
export function withdraw(s, id) {
  const o = s.owned[id];
  if (!o?.ad) return false;
  for (const key of o.contacts) {
    const chat = s.chats[key];
    if (!chat.closed && chat.buyer.stage === "agreed") reputation(s, -2);
    close(s, chat, "Объявление снято.", chat.buyer.stage === "agreed");
  }
  o.ad = null;
  return true;
}
export function list(s, id, data) {
  const o = s.owned[id];
  if (
    !s.garage.includes(id) ||
    o.jobs.length ||
    !Number.isSafeInteger(data.price) ||
    data.price < 1 ||
    data.price > 100000000 ||
    !Object.hasOwn(templates, data.template) ||
    typeof data.text !== "string" ||
    data.text.length > 1200
  )
    return false;
  const visible = known(s, id);
  const disclosed = visible
    .filter((d) => data.disclosed.includes(d.id))
    .map((d) => d.id);
  const omitted = visible
    .filter((d) => !wear(d) && !disclosed.includes(d.id))
    .map((d) => d.id);
  const falseClaim =
    (data.template === "perfect" && s.reports[vehicles[id].vin]?.accident) ||
    (["perfect", "dealer"].includes(data.template) &&
      visible.some((d) => !wear(d)));
  const ad = {
    repairs: o.repairs.map((j) => j.description),
    photo: car(id).photo,
    price: data.price,
    template: data.template,
    text: data.text,
    negotiable: !!data.negotiable,
    disclosed,
    omitted,
    falseClaim: !!falseClaim,
  };
  if (o.ad) withdraw(s, id);
  o.ad = { ...ad, since: now(s), next: now(s) + balance.leadMinutes };
  return true;
}
function lead(s, o, reserve = false) {
  const id = o.id,
    ad = o.ad,
    v = vehicles[id],
    age = now(s) - ad.since;

  const index = reserve ? 2 : o.round % buyers.length;
  o.round++;
  const npc = candidate(s, index, id);
  if (!npc) return false;
  const preferred = npc.body === car(id).body;
  const value = valuation(s, id, true);
  const budget = Math.min(
    npc.budget,
    Math.round((value * (preferred ? 1.06 : 1)) / 1000) * 1000,
  );
  const interest =
    v.demand +
    s.reputation / 500 +
    Math.min(0.15, age / 6000) +
    (preferred ? 0.1 : 0);
  if (
    !reserve &&
    (ad.price > budget * interest ||
      ad.price > budget * 1.35 ||
      (!ad.negotiable && ad.price > budget))
  ) {
    s.peopleSerial = npc.serial + 1;
    return;
  }
  const key = "buyer-" + index + "-" + id + "-" + o.round;
  const offer = reserve
    ? Math.min(ad.price, budget, Math.floor(value * 0.72))
    : ad.negotiable
      ? Math.min(
          budget,
          Math.max(1, Math.round(ad.price * (1 - npc.bargain / 100))),
        )
      : ad.price;
  const buyer = {
    id,
    index,
    stage: reserve ? "offer" : "question",
    hidden: [],
    told: [],
    reserve,
    limit: budget,
    offer,
    expires: now(s) + npc.patience * span,
  };
  const chat = (s.chats[key] = {
    node: "buyer",
    person: npc,
    buyer,
    history: [],
    pending: [],
    order: 0,
    unread: 0,
    attitude: 0,
  });
  o.contacts.push(key);
  s.peopleSerial = npc.serial + 1;
  incoming(
    s,
    chat,
    car(id).brand +
      " " +
      car(id).model +
      " · " +
      (reserve
        ? "Срочный выкуп за " + rub(offer) + ". Оформим сегодня?"
        : npc.line),
  );
  if (!reserve && npc.npc === 101) {
    chat.repeatQuestion = true;
    incoming(s, chat, "Нашёл запрет регистрационных действий.");
    incoming(s, chat, npc.line);
  }
  return true;
}
export function quick(s, id) {
  const o = s.owned[id];
  if (
    !o?.ad ||
    o.jobs.length ||
    o.quickDay === s.day ||
    o.contacts.some((k) => !s.chats[k].closed && s.chats[k].buyer.reserve)
  )
    return false;
  if (!lead(s, o, true)) return false;
  o.quickDay = s.day;
  return true;
}
export function recoverSales(s, run = true) {
  s.peopleSerial ??= Object.values(s.chats).filter((c) => c.buyer).length;
  for (const [k, c] of Object.entries(s.chats)) {
    if (!c.buyer) {
      const seller = car(k);
      if (seller)
        c.person ??= profile(
          seller.photo,
          {},
          { name: seller.seller, gender: seller.gender || "m" },
        );
      continue;
    }
    const b = c.buyer,
      t = buyers[b.index];
    c.person ??= profile(b.index, t, { name: t.name, gender: t.gender });
    if (!["question", "inspect", "found", "offer", "agreed"].includes(b.stage))
      b.expires = now(s);
    if (!Number.isFinite(b.expires) || b.expires > now(s) + span * 4)
      b.expires = now(s);
  }
  for (const id of s.garage) {
    const o = s.owned[id];
    if (!o?.ad) continue;
    o.contacts = Object.keys(s.chats).filter(
      (k) => s.chats[k].buyer?.id === id,
    );
    o.round = Math.max(
      o.round || 0,
      ...o.contacts.map((k) => Number(k.split("-").at(-1)) || 0),
    );
    if (!Number.isFinite(o.ad.next) || o.ad.next > now(s) + balance.leadMinutes)
      o.ad.next = now(s);
  }
  if (run && !s.finished && !s.ending) processSales(s);
}
export function processSales(s) {
  for (const chat of Object.values(s.chats)) {
    if (chat.buyer && !chat.closed && chat.buyer.expires <= now(s)) {
      if (chat.buyer.stage === "agreed") reputation(s, -2);
      close(s, chat, talk(chat, "expire"));
    }
  }
  for (const id of s.garage) {
    const o = s.owned[id];
    if (!o?.ad || o.ad.next > now(s)) continue;
    // A skip may cover several two-hour slots. Scan up to one complete pool.
    const slots = 1 + Math.floor((now(s) - o.ad.next) / balance.leadMinutes);
    o.ad.next += slots * balance.leadMinutes;
    for (let i = 0; i < Math.min(slots, buyers.length); i++) {
      if (o.contacts.filter((k) => !s.chats[k].closed).length >= 3) break;
      lead(s, o);
    }
  }
  for (const claim of s.claims) {
    if (claim.done || now(s) < claim.due) continue;
    claim.done = true;
    incoming(s, s.chats[claim.key], claim.text);
    reputation(s, claim.delta);
  }
}
export function buyerOptions(s, b) {
  const o = s.owned[b.id],
    ad = o.ad;
  if (!ad) return [];
  const decline = { id: "reject", text: "Отказаться от сделки" };
  if (b.stage === "agreed")
    return [
      { id: "sign", text: "Оформить продажу · " + rub(b.offer) },
      decline,
    ];
  if (b.stage === "offer")
    return [
      { id: "accept", text: "Согласиться на " + rub(b.offer) },
      ...(!b.reserve && !b.counter && ad.negotiable && b.offer < ad.price
        ? [
            {
              id: "counter",
              text: "Предложить " + rub(Math.ceil((ad.price + b.offer) / 2)),
            },
          ]
        : []),
      decline,
    ];
  if (b.stage === "found")
    return [
      { id: "admit", text: "Учтём это в цене" },
      { id: "deny", text: "Не согласен с результатом" },
      decline,
    ];
  if (b.stage === "inspect")
    return [
      { id: "allow", text: "Хорошо, проверяйте" },
      { id: "skip", text: "Без проверок" },
      decline,
    ];
  const v = vehicles[b.id],
    c = car(b.id);
  const honest =
    known(s, b.id)
      .map((d) => d.description)
      .join(", ") || "Подтверждённых дефектов у меня нет";
  const repairs = o.repairs.map((j) => j.description).join(", ") || "не было";
  const history = s.reports[v.vin];
  return [
    {
      id: "truth",
      text:
        honest +
        ". По приборке " +
        c.mileage +
        " км. ДТП: " +
        (history?.accident || "полных данных нет") +
        ". Мой ремонт: " +
        repairs +
        ".",
      photo: b.id,
      document: v.vin + " · " + c.model + " · " + c.year + " г.",
    },
    { id: "avoid", text: "Всё покажу на месте." },
    { id: "lie", text: "Ни одного недостатка, ДТП не было. Гарантирую." },
    decline,
  ];
}
function propose(s, chat) {
  const b = chat.buyer;
  b.stage = "offer";
  chat.discount = b.offer < s.owned[b.id].ad.price && !b.reserve;
  incoming(s, chat, talk(chat, "offer") + " " + rub(b.offer) + ". Подойдёт?");
  if (chat.discount && chat.person.bargain >= 8) {
    chat.extraDiscount = true;
    incoming(s, chat, "А ещё на дорогу скинете?");
  }
}
export function buyerReply(s, chat, choice) {
  const b = chat.buyer,
    o = s.owned[b.id],
    ad = o.ad,
    n = chat.person;
  if (choice === "reject") {
    if (b.stage === "agreed") reputation(s, -2);
    close(s, chat, talk(chat, "bye"));
  } else if (b.stage === "question") {
    b.told = choice === "truth" ? known(s, b.id).map((d) => d.id) : [];
    b.hidden = known(s, b.id)
      .filter(
        (d) =>
          !wear(d) &&
          !b.told.includes(d.id) &&
          (choice === "lie" || !ad.disclosed.includes(d.id)),
      )
      .map((d) => d.id);
    b.lied =
      choice === "lie" &&
      (b.hidden.length > 0 || !!s.reports[vehicles[b.id].vin]?.accident);
    s.integrity += b.lied ? -3 : choice === "truth" ? 1 : 0;
    if (n.inspect || choice === "avoid") {
      b.stage = "inspect";
      incoming(s, chat, talk(chat, "inspect"));
    } else propose(s, chat);
  } else if (choice === "skip") close(s, chat, talk(chat, "refuse"));
  else if (choice === "allow") {
    const history = reports[vehicles[b.id].vin];
    if (n.skill >= 2) {
      if (history.accident)
        fact(s, b.id, "buyerCrash", "Проверка покупателя", history.accident);
      if (history.restrictions !== "Не зарегистрированы") {
        fact(
          s,
          b.id,
          "buyerLegal",
          "Проверка покупателя",
          history.restrictions,
        );
        if (n.strict >= 2)
          return close(
            s,
            chat,
            phrase(
              n,
              "Наш{ёл|ла} запрет регистрационных действий. Не готов{|а} покупать.",
            ),
          );
      }
    }
    const detected = o.issues.filter(
      (d) =>
        !wear(d) && (n.skill === 3 || serious(d) || d.category === "Кузов"),
    );
    const unexpected = detected.filter(
      (d) => !ad.disclosed.includes(d.id) && !b.told.includes(d.id),
    );
    for (const d of detected) reveal(s, b.id, d, "Проверка покупателя");
    const proof =
      detected.some((d) => b.hidden.includes(d.id)) || b.lied || ad.falseClaim;
    if (proof) {
      reputation(s, -4);
      s.integrity -= 3;
      chat.attitude -= 2;
      b.caught = true;
    }
    if (unexpected.length || proof) {
      const msg =
        "После проверки есть вопросы: " +
        (unexpected.map((d) => d.description).join(", ") ||
          "сведения расходятся с заявлением") +
        ". ";
      if (!ad.negotiable || (proof && n.strict >= 3))
        return close(s, chat, msg + "Сделки не будет.");
      b.stage = "found";
      b.limit = Math.min(b.limit, Math.max(1, Math.floor(b.offer * 0.93)));
      b.offer = b.limit;
      incoming(s, chat, msg + "По цене уступите?");
    } else propose(s, chat);
  } else if (choice === "deny") {
    if (b.caught) s.integrity--;
    close(s, chat, "Тогда я откажусь.");
  } else if (choice === "admit") {
    s.integrity++;
    b.hidden = [];
    propose(s, chat);
  } else if (choice === "counter") {
    b.counter = true;
    const ask = Math.ceil((ad.price + b.offer) / 2);
    if (ask <= b.limit) {
      b.offer = ask;
      incoming(s, chat, "Договорились, " + rub(ask) + ".");
    } else
      incoming(
        s,
        chat,
        "Выше не потяну. Моё последнее предложение — " + rub(b.offer) + ".",
      );
  } else if (choice === "accept") {
    b.stage = "agreed";
    incoming(s, chat, talk(chat, "agree"));
  }
}
export function sell(s, key, amount, advance) {
  const chat = s.chats[key],
    b = chat?.buyer;
  if (
    !b ||
    chat.closed ||
    b.stage !== "agreed" ||
    b.offer !== amount ||
    b.expires <= now(s) ||
    s.minute + balance.sale > game.end
  )
    return false;
  const id = b.id,
    o = s.owned[id];
  if (!o.ad || !s.garage.includes(id) || o.jobs.length) return false;
  const expenses = costs(s, id);
  const profit = amount - expenses.total;
  const concealed = b.hidden.length || b.lied || o.ad.falseClaim;
  if (!pay(s, "sale", amount, id, "Продажа")) return false;
  for (const contact of o.contacts)
    close(
      s,
      s.chats[contact],
      contact === key ? "Спасибо за сделку!" : "Машина уже продана.",
      false,
    );
  o.sold = {
    id,
    instance: o.instance,
    type: "sale",
    ...stamp(s),
    price: amount,
    expenses,
    profit,
    key,
    ad: o.ad,
  };
  s.trades.push(o.sold);
  o.ad = null;
  s.garage = s.garage.filter((x) => x !== id);
  if (!b.caught) {
    s.integrity += concealed
      ? -4
      : 1 +
        (o.issues.some(
          (d) =>
            serious(d) &&
            (o.sold.ad.disclosed.includes(d.id) || b.told.includes(d.id)),
        )
          ? 1
          : 0);
    if (!concealed) reputation(s, 2);
    else
      s.claims.push({
        key,
        due: now(s) + balance.claimDays * span,
        delta: -5,
        text: b.hidden.length
          ? "В сервисе нашли дефект: " +
            o.issues.find((d) => b.hidden.includes(d.id)).description +
            ". Вы об этом промолчали."
          : phrase(
              chat.person,
              "Проверил{|а} историю машины. Она не совпадает с вашими обещаниями.",
            ),
      });
  }
  if (profit > 0) unlock(s, "gain");
  if (profit < -100000) unlock(s, "loss");
  if (o.issues.some(serious)) unlock(s, "junk");
  advance(s, balance.sale);
  return true;
}
