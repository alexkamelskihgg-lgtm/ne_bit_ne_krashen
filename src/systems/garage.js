import { cars, vehicles, reports } from "./rotation.js";
import game from "../data/game.json" with { type: "json" };
import balance from "../data/balance.json" with { type: "json" };

export const car = (id) => cars.find((c) => c.id === id);
export const span = game.end - game.start;
export const now = (s) => (s.day - 1) * span + s.minute - game.start;
export const stamp = (s) => ({ day: s.day, minute: s.minute });
export const sum = (list, fn) => list.reduce((n, x) => n + fn(x), 0);
export const serious = (d) => d.severity === "Серьёзный дефект";
export const wear = (d) => d.severity === "Естественный износ";
export function unlock(s, key) {
  const flag = "trade:" + key;
  if (!s.flags.includes(flag)) s.flags.push(flag);
}
export function pay(s, type, amount, vehicle, description) {
  if (
    !Number.isSafeInteger(amount) ||
    !Number.isSafeInteger(s.cash + amount) ||
    s.cash + amount < 0
  )
    return false;
  s.cash += amount;
  s.ledger.push({
    id: s.ledger.length + 1,
    ...stamp(s),
    type,
    amount,
    vehicle,
    description,
    balance: s.cash,
  });
  return true;
}
// Earlier versions saved paid checks as dated findings, without a ledger.
export function importExpenses(s) {
  const items = [];
  for (const [id, f] of Object.entries(s.checks)) {
    for (const [k, r] of Object.entries(f.results)) {
      const type = k.startsWith("report-")
        ? "report"
        : k === "service" && !vehicles[id]?.refuses
          ? "service"
          : null;
      if (type)
        items.push({
          day: r.day,
          minute: r.minute,
          vehicle: id,
          type,
          description: r.source,
          amount: -balance[type].cost,
        });
    }
  }
  items.sort((a, b) => a.day - b.day || a.minute - b.minute);
  let value = s.cash - sum(items, (x) => x.amount);
  s.ledger = items.map((x, i) => ({
    ...x,
    id: i + 1,
    balance: (value += x.amount),
  }));
}
export function costs(s, id) {
  const entries = s.ledger.filter((x) => x.vehicle === id);
  const of = (...types) =>
    -sum(
      entries.filter((x) => types.includes(x.type)),
      (x) => x.amount,
    );
  const checks = of("report", "service"),
    repairs = of("repair"),
    other = of("other", "share"),
    price = of("buy");
  return {
    checks,
    repairs,
    price,
    other,
    total: checks + repairs + price + other,
  };
}
export const asking = (s, id) => s.prices[id] ?? car(id)?.price;
export function risk(s, id) {
  const f = s.checks[id];
  return [
    f?.results.mismatch?.text,
    f?.results.buyerLegal?.text,
    ...(f?.numbers || [])
      .map((n) => s.reports[n]?.restrictions)
      .filter((v) => v && v !== "Не зарегистрированы"),
  ].filter(Boolean);
}
export function disclosed(s, id) {
  return vehicles[id].issues.filter(
    (d) =>
      d.disclosedBy &&
      s.chats[id]?.history.some(
        (m) => !m.out && m.text.includes(d.disclosedBy),
      ),
  );
}
export function purchaseError(s, id) {
  if (!car(id) || s.owned[id]) return "Объявление недоступно";
  if (s.chats[id]?.closed || s.answers.includes(id + ":stop"))
    return "Продавец прекратил переговоры";
  if (s.chats[id]?.pending.length) return "Дождитесь ответа продавца";
  if (s.garage.length >= s.capacity) return "В гараже нет свободных мест";
  if (s.cash < asking(s, id)) return "Недостаточно денег";
  if (s.minute + balance.purchase > game.end)
    return "Не хватит времени до 21:00";
  return "";
}
export function buy(s, id, confirmed, advance) {
  if (purchaseError(s, id) || confirmed !== asking(s, id)) return false;
  const price = asking(s, id);
  if (!pay(s, "buy", -price, id, "Покупка")) return false;
  advance(s, balance.purchase);
  const f = (s.checks[id] ??= { results: {}, numbers: [], notes: [] });
  f.arrived = true;
  // A refusal by the former owner no longer prevents a workshop visit.
  if (s.flags.includes("serviceRefused:" + id) && f.results.service) {
    f.results.refusal = f.results.service;
    delete f.results.service;
  }
  const instance = "owned-" + id;
  s.owned[id] = {
    instance,
    id,
    source: structuredClone(car(id)),
    purchase: { ...stamp(s), price, checks: costs(s, id).checks },
    issues: structuredClone(vehicles[id].issues),
    jobs: [],
    repairs: [],
    ad: null,
    sold: null,
    contacts: [],
    round: 0,
  };
  s.garage.push(id);
  s.favorites = s.favorites.filter((x) => x !== id);
  if (s.chats[id]) s.chats[id].closed = true;
  for (const d of disclosed(s, id)) reveal(s, id, d, "Сообщение продавца");
  if (vehicles[id].kei) unlock(s, "kei");
  s.trades.push({ type: "buy", id, instance, price, ...stamp(s) });
  return true;
}
export function expand(s, level) {
  const cost = balance.garage[level];
  if (
    level !== s.capacity ||
    !cost ||
    !pay(s, "expand", -cost, null, "Гараж до " + (level + 2) + " мест")
  )
    return false;
  s.capacity += 2;
  return true;
}
export const known = (s, id) =>
  s.owned[id].issues.filter((d) => s.checks[id].known?.[d.id]);
export function reveal(s, id, d, source) {
  const f = s.checks[id];
  f.known ??= {};
  if (f.known[d.id]) return;
  f.known[d.id] = {
    description: d.description,
    severity: d.severity,
    cost: null,
  };
  const key = "found-" + d.id;
  f.results[key] = {
    id: id + ":" + key,
    car: id,
    source,
    type: key,
    text: d.description,
    certainty: "Факт",
    related: [],
    ...stamp(s),
  };
  s.evidence.push(id + ":" + key);
  if (!s.defects.includes(d.id)) s.defects.push(d.id);
}
export function work(d, method, s, id) {
  const [service, diy, ratio] = d.work ?? balance.work[d.category];
  if (
    method === "dima" &&
    diy &&
    ["active", "done"].includes(s.quests.dima?.status) &&
    s.day % 2 === 1 &&
    s.minute >= 900 &&
    s.away?.dima !== s.day
  )
    return { cost: Math.round(d.cost * ratio * 0.8), minutes: diy };
  if (
    method === "printed" &&
    d.decorative &&
    s.print?.id === id &&
    s.print.stage === "collected"
  )
    return { cost: 0, minutes: 30 };
  if (method === "service") return { cost: d.cost, minutes: service };
  if (method === "self" && diy)
    return { cost: Math.round(d.cost * ratio), minutes: diy };
}
export function order(s, id, { issue, method }, advance) {
  const o = s.owned[id];
  if (!s.garage.includes(id) || o.ad || o.jobs.some((j) => j.issue === issue))
    return false;
  const d = known(s, id).find((x) => x.id === issue);
  const spec = d && work(d, method, s, id);
  if (!spec) return false;
  const manual = method !== "service";
  if (manual && (o.jobs.length || s.minute + spec.minutes > game.end))
    return false;
  const due = (o.jobs.at(-1)?.due ?? now(s)) + spec.minutes;
  if (
    due > span * game.days ||
    !pay(s, "repair", -spec.cost, id, "Ремонт · " + d.description)
  )
    return false;
  o.jobs.push({
    ...spec,
    ...stamp(s),
    id: o.instance + "-" + issue,
    issue,
    method,
    due,
    description: d.description,
  });
  if (manual) advance(s, spec.minutes);
  return true;
}
// Retire only affected measurements. Old findings remain readable and pinned.
function archiveMeasurements(s, f, job, changes) {
  const keys = Object.keys(changes);
  if (changes.scan) keys.push("start");
  for (const key of keys) {
    const item = f.results[key];
    if (!item) continue;
    const archive = job.id + "-" + key;
    const uid = item.car + ":" + archive;
    f.results[archive] = {
      ...item,
      id: uid,
      source: item.source + " · до ремонта",
    };
    s.evidence = s.evidence.map((e) => (e === item.id ? uid : e));
    delete f.results[key];
    f.notes = f.notes.map((n) => (n === key ? archive : n));
    if (key === "scan" && f.scan) {
      (f.oldScans ??= []).push(f.scan);
      delete f.scan;
    }
  }
}
export function complete(s) {
  for (const id of s.garage) {
    const o = s.owned[id];
    while (o.jobs.length && o.jobs[0].due <= now(s)) {
      const job = o.jobs.shift();
      const d = o.issues.find((x) => x.id === job.issue);
      o.issues = o.issues.filter((x) => x.id !== job.issue);
      delete s.checks[id].known[job.issue];
      s.defects = s.defects.filter((x) => x !== job.issue);
      o.repairs.push({ ...job, finished: job.due });
      Object.assign((o.after ??= {}), d.after);
      if ((car(id).base ?? o.id) === "rio")
        o.after.drive = o.issues.length
          ? "Остался симптом второго узла. Проверка не завершена."
          : "Двигатель работает ровно, гула нет.";

      archiveMeasurements(s, s.checks[id], job, {
        ...d.after,
        ...((car(id).base ?? id) === "rio" ? { drive: true } : {}),
      });
      const found = o.issues.find((x) => x.id === d.reveals);
      if (found) reveal(s, id, found, "При ремонте");
      s.notice =
        (s.notice ? s.notice + " · " : "") +
        car(id).model +
        " · Ремонт завершён: " +
        d.description +
        (found ? " · Найдено: " + found.description : "");
      if (["self", "dima"].includes(job.method) && ++s.manual >= 5)
        unlock(s, "diy");
    }
  }
}
export function valuation(s, id, actual = false) {
  const v = vehicles[id],
    c = car(id),
    f = s.checks[id];
  const issues = actual ? s.owned[id].issues : known(s, id);
  const history = s.reports[v.vin];
  const miles = actual
    ? v.actualMileage
    : Math.max(c.mileage, ...Object.values(history?.mileage || {}));
  const crash = actual ? v.crash : history?.accident || f.results.buyerCrash;
  const legal =
    (actual ? reports[v.vin] : history)?.restrictions ||
    f.results.buyerLegal?.text;
  const base = v.market * (0.85 + 0.15 * v.demand + (v.rare ? 0.04 : 0));
  const excess = Math.max(0, miles - (2027 - c.year) * 14000);
  const deduction = sum(issues, (d) => d.cost * balance.repairRecovery);
  const estimate =
    base -
    deduction -
    excess * 0.22 -
    (crash ? 18000 : 0) -
    (legal && legal !== "Не зарегистрированы" ? 150000 : 0) +
    (history?.service || f.papers ? 4000 : 0);
  return Math.max(10000, Math.round(estimate / 1000) * 1000);
}
export function stats(s) {
  const sales = s.trades.filter((x) => x.type === "sale");
  const profit = sum(sales, (x) => x.profit);
  return {
    profit,
    sales,
    expenses: -sum(s.ledger, (x) =>
      x.type === "principal" ? 0 : Math.min(x.amount, 0),
    ),
    revenue: sum(sales, (x) => x.price),
    assets: sum(s.garage, (id) => valuation(s, id)),
    repairs: sum(Object.values(s.owned), (o) => o.repairs.length),
    best: sales
      .filter((x) => x.profit > 0)
      .sort((a, b) => b.profit - a.profit)[0],
    worst: sales
      .filter((x) => x.profit < 0)
      .sort((a, b) => a.profit - b.profit)[0],
  };
}

// Do not recognise an asking price or unrealised markup as earned capital.
export function equity(s) {
  const debt = s.loan && !s.loan.paid ? s.loan.principal : 0;
  return (
    s.cash -
    debt +
    sum(
      s.garage.filter((id) => s.owned[id] && !s.owned[id].sold),
      (id) => {
        const { price, repairs } = costs(s, id);
        return Math.min(price + repairs, valuation(s, id));
      },
    )
  );
}
