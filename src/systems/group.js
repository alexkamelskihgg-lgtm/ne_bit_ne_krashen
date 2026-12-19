import { equity } from "./garage.js";
import refs from "../data/references.json" with { type: "json" };
import script from "../data/group.json" with { type: "json" };
import { ids } from "./contacts.js";
import { cars, vehicles, active } from "./rotation.js";
import friends from "../data/friends.json" with { type: "json" };
export const members = Object.fromEntries(
  Object.entries(ids)
    .filter(([key]) => key !== "katya")
    .map(([key, id]) => [id, friends[key].name]),
);
members[0] = "Владос";
export const title = "любители техасского холдема";
const rub = (n) => n.toLocaleString("ru-RU") + " ₽";
const format = (line, context) =>
  line.replace(/\{(\w+)\}/g, (_, key) => context[key]);
function post(s, m) {
  const g = s.chats.holdem;
  g.history.push({
    ...m,
    out: m.sender === 0,
    day: s.day,
    minute: s.minute,
    seq: ++s.sequence,
  });
  g.order = ++s.serial;
  if (m.sender) g.unread++;
}
export function deliverGroup(s) {
  const g = s.chats.holdem;
  const m = g.pending.shift();
  if (m) post(s, m);
}
function flush(s) {
  while (s.chats.holdem.pending.length) deliverGroup(s);
}
function enqueue(s, key, chain, context = {}, parent = null) {
  const g = s.chats.holdem;
  const start = g.history.length + g.pending.length;
  for (const [i, line] of chain.lines.entries()) {
    const { who, text, quote } = line;
    g.pending.push({
      sender: who === "me" ? 0 : ids[who],
      text: format(text, context),
      chain: key,
      ...(line.discovery && { discovery: line.discovery }),
      quote: quote != null ? start + quote : i === 0 ? parent : null,
    });
  }
  g.choice = chain.reply
    ? {
        id: "group-" + key,
        text: chain.reply,
        answer: chain.answer,
        parent: start + chain.lines.length - 1,
      }
    : null;
}
export function respond(s, choice) {
  const g = s.chats.holdem;
  post(s, { sender: 0, text: choice.text, quote: choice.parent });
  enqueue(s, choice.id, { lines: choice.answer }, {}, g.history.length - 1);
  return true;
}
export function share(s, id) {
  const c = cars.find((c) => c.id === id);
  if (!active(s, c)) return false;
  flush(s);
  const g = s.chats.holdem,
    price = s.prices[id] ?? c.price;
  post(s, {
    sender: 0,
    text: c.brand + " " + c.model + " · " + c.year + " · " + rub(price),
    photo: id,
    link: id,
    price,
  });
  const topic = s.checks[id]?.results.mismatch
    ? "docs"
    : c.color === "Чёрный"
      ? "black"
      : c.kei
        ? "kei"
        : c.mileage > 240000
          ? "mileage"
          : price > 900000
            ? "expensive"
            : c.body === "Универсал"
              ? "wagon"
              : price < 300000
                ? "cheap"
                : "regular";
  const ref = refs[id];
  if (
    ref?.lines &&
    topic !== "docs" &&
    !g.history.some((m) => m.topic === "ref-" + id)
  ) {
    g.history.at(-1).topic = "ref-" + id;
    enqueue(s, "ref-" + id, ref, {}, g.history.length - 1);
    return true;
  }
  const variants = script.cards[topic];
  const n = g.history.filter((m) => m.topic === topic).length;
  g.history.at(-1).topic = topic;
  const chain = variants[n % variants.length];
  enqueue(
    s,
    "card-" + id,
    chain,
    {
      model: c.model,
      price: rub(price),
      km: c.mileage.toLocaleString("ru-RU"),
      body: c.body.toLowerCase(),
      year: c.year,
    },
    g.history.length - 1,
  );
  return true;
}
export function openGroup(s) {
  if (s.intro || s.ending || s.finished) return;
  const g = (s.chats.holdem ??= {
    node: "group",
    order: 0,
    unread: 0,
    history: [],
    pending: [],
    counts: {},
  });
  if (g.day === s.day) return;
  g.day = s.day;
  g.reactions = 0;
  enqueue(s, "day" + s.day, script.days[s.day - 1]);
  deliverGroup(s);
}
export function beforeGroup(s, type) {
  if (
    type === "nextDay" &&
    !s.ending &&
    !s.finished &&
    s.chats.holdem &&
    s.day < 30
  )
    flush(s);
  return {
    millionaire: s.flags.includes("ref:dynasty"),
    trades: s.trades.length,
    flags: s.flags.length,
    repairs: s.garage.map((id) => [id, s.owned[id]?.repairs.length]),
  };
}
export function updateGroup(s, type, id, before) {
  if (s.intro || s.ending || s.finished) return;
  openGroup(s);
  const g = s.chats.holdem;
  if (
    type === "read" &&
    id === "holdem" &&
    !s.flags.includes("condensed") &&
    g.history.some((m) => m.discovery === "condensed")
  )
    s.flags.push("condensed");
  if (g.reactions >= 2) return;
  function trigger(key, model = "", amount = 0) {
    const variants = script.events[key],
      n = g.counts[key] ?? 0;
    if (n >= variants.length || g.reactions >= 2 || g.last?.[key] === s.day)
      return;
    (g.last ??= {})[key] = s.day;
    g.counts[key] = n + 1;
    g.reactions++;
    enqueue(s, key, variants[n], { model, amount: rub(amount) });
  }
  if (s.trades.length > before.trades) {
    const t = s.trades.at(-1),
      c = cars.find((a) => a.id === t.id),
      model = c.brand + " " + c.model;
    if (t.type === "sale") {
      if (t.profit >= 100000) trigger("big", model, t.profit);
      else if (t.profit <= -100000) trigger("loss", model, -t.profit);
      if (t.profit > 0 && s.trades.filter((x) => x.profit > 0).length === 1)
        trigger("first", model, t.profit);
    } else if (vehicles[t.id].rare || c.model === "Sera")
      trigger("rare", model);
    else if (Object.keys(s.checks[t.id]?.known ?? {}).length)
      trigger("issue", model);
  }
  const flags = s.flags.slice(before.flags);
  if (flags.includes("fraudConfirmed")) trigger("fraud");
  else if (flags.includes("mismatch")) trigger("docs");
  if (flags.includes("repairFailed")) trigger("failed");
  if (flags.some((f) => f.endsWith(":done"))) trigger("quest");
  for (const [key, n] of before.repairs) {
    const o = s.owned[key];
    if (
      o?.repairs
        .slice(n)
        .some(
          (job) =>
            s.checks[key].known?.[
              vehicles[key].issues.find((x) => x.id === job.issue)?.reveals
            ],
        )
    )
      trigger("repair", cars.find((c) => c.id === key).model);
  }
  if (!before.millionaire && s.flags.includes("ref:dynasty"))
    trigger("million", "", equity(s));
}
