import {
  beforeGroup,
  updateGroup,
  deliverGroup,
  share,
  respond,
} from "./group.js";
import { referenceEvents, delivered } from "./references.js";
import { nodes, cars, active, updateMarket } from "./rotation.js";
import {
  fairDocument,
  encounter,
  extras,
  updateFriends,
  sideReply,
  assistance,
} from "./friends.js";
import { sellerPerson, syncContacts } from "./contacts.js";
import { phrase, tones, react } from "./people.js";
import { quick } from "./sales.js";
import { buy, expand, complete, order } from "./garage.js";
import {
  list,
  withdraw,
  processSales,
  buyerOptions,
  buyerReply,
  sell,
} from "./sales.js";
import { inspect, receive } from "./inspection.js";
import story from "../data/story.json" with { type: "json" };
import game from "../data/game.json" with { type: "json" };

export function matches(s, when = {}) {
  const checks = {
    notAnswer: (v) => !s.answers.includes(v),
    scanCount: (v) => s.scanFaults.length >= v,
    day: (v) => s.day === v,
    minute: (v) => s.minute >= v,
    before: (v) => s.minute < v,
    cash: (v) => s.cash >= v,
    answer: (v) => s.answers.includes(v),
    anyAnswer: (v) => v.some((a) => s.answers.includes(a)),
    defect: (v) => s.defects.includes(v),
    event: (v) => s.events.includes(v),
    flag: (v) => s.flags.includes(v),
    action: (v) => s.actions.includes(v),
    evidence: (v) => s.evidence.includes(v),
    ending: (v) => s.ending === v,
    notOwned: (v) => !s.garage.includes(v) && !s.owned[v],
  };
  return Object.entries(when).every(([key, v]) => checks[key]?.(v));
}

function add(list, item) {
  if (item && !list.includes(item)) list.push(item);
}
function effects(s, e = {}, who) {
  for (const key of ["flag", "action", "evidence"])
    add(s[key === "evidence" ? key : key + "s"], e[key]);
  if (e.attitude) s.chats[who].attitude += e.attitude;
  if (e.price !== undefined)
    s.prices[who] = Math.min(e.price, s.prices[who] ?? Infinity);
  if (e.ending) s.ending = e.ending;
  if (e.start) enter(s, e.start, e.delay);
  if (e.trigger) emit(s, e.trigger);
}

export function emit(s, action, rules = story.events) {
  for (const rule of rules) {
    if (s.ending || (!rule.repeat && s.events.includes(rule.id))) continue;
    if ((!rule.on || rule.on === action) && matches(s, rule.when)) {
      add(s.events, rule.id);
      effects(s, rule.effects, rule.who);
    }
  }
}
function record(s, chat, item, out = false) {
  chat.history.push({ ...item, out, day: s.day, minute: s.minute });
  chat.order = ++s.serial;
  if (!out) chat.unread++;
}
function enter(s, id, delay = 0) {
  const node = nodes[id];
  const chat = (s.chats[node.who] ??= {
    history: [],
    pending: [],
    unread: 0,
    order: 0,
    attitude: 0,
  });
  chat.closed = false;
  chat.node = id;
  chat.delay = delay;
  chat.pending.push(
    ...node.messages.map((m) => (typeof m === "string" ? { text: m } : m)),
  );
  effects(s, node.effects, node.who);
  emit(s, "node:" + id);
}
// Only presentation advances on a real-time tick. The queue survives reloads.
function deliver(s) {
  for (const chat of Object.values(s.chats)) {
    if (!chat.pending.length) continue;
    if (chat.node === "group") {
      deliverGroup(s);
      continue;
    }
    if (chat.delay > 0) {
      chat.delay--;
      continue;
    }
    const item = { ...chat.pending.shift() };
    if (chat.person) item.text = phrase(chat.person, item.text);
    fairDocument(s, nodes[chat.node].who, item);
    record(s, chat, item);
    receive(s, nodes[chat.node].who, item);
    delivered(s, chat.node);
    if (chat.node === "trueno.tech") add(s.flags, "tofu");
    const next = nodes[chat.node].then;
    if (!chat.pending.length && next) enter(s, next);
  }
}
export function options(s, who) {
  const chat = s.chats[who];
  if (
    seller(who) &&
    !active(
      s,
      cars.find((c) => c.id === who),
    ) &&
    !s.owned[who]
  )
    return [];
  if (!chat || chat.closed || chat.pending.length || s.ending) return [];
  if (who === "holdem") return chat.choice ? [chat.choice] : [];
  const extra = extras(s, who);
  if (chat.node === "friend") return extra;
  if (chat.offended) return tones(chat);
  if (chat.buyer)
    return [
      ...buyerOptions(s, chat.buyer),
      ...(["offer", "question"].includes(chat.buyer.stage) ? tones(chat) : []),
    ];

  const node = nodes[chat.node];
  const opts = (nodes[node.menu]?.options ?? node.options ?? []).filter(
    (o) =>
      (o.repeat || !s.answers.includes(who + ":" + o.id)) && matches(s, o.when),
  );
  return [
    ...opts.map((o) =>
      o.id === "explain" && !s.answers.includes(who + ":crash")
        ? { ...o, text: "В отчёте удар в лонжерон. Что тогда ремонтировали?" }
        : o,
    ),
    ...(chat.person && opts.length ? tones(chat) : []),
    ...extra,
  ];
}
const seller = (id) => cars.some((c) => c.id === id);
export function advance(s, amount) {
  if (!Number.isInteger(amount) || amount <= 0 || s.minute + amount > game.end)
    return false;
  s.minute += amount;
  complete(s);
  processSales(s);
  emit(s, "clock");
  return true;
}
function reply(s, who, id) {
  const option = options(s, who).find((o) => o.id === id);
  if (!option || id === "sign") return false;
  const chat = s.chats[who];
  if (who === "holdem") return respond(s, option);
  if (seller(who) && chat.paidDay !== s.day) {
    if (!advance(s, 15)) return false;
    chat.paidDay = s.day;
  }
  const { text, photo, link, document } = option;
  record(
    s,
    chat,
    {
      text,
      ...(photo && { photo }),
      ...(link && { link }),
      ...(document && { document }),
    },
    true,
  );
  if (id.startsWith("side-")) return sideReply(s, who, id, advance);
  if (react(s, chat, id)) return true;
  if (chat.buyer) {
    buyerReply(s, chat, id);
    emit(s, "buyer:" + id);
    return true;
  }
  add(s.answers, who + ":" + id);
  effects(s, option.effects, who);
  if (option.next) enter(s, option.next);
  else chat.closed = true;
  emit(s, "reply:" + who + ":" + id);
  return true;
}

export function act(s, type, id, value) {
  if (
    ["open", "toggle", "contact", "buy", "inspect", "shar", "dan"].includes(
      type,
    ) &&
    seller(id) &&
    !s.owned[id] &&
    !active(
      s,
      cars.find((c) => c.id === id),
    )
  )
    return false;
  const before = beforeGroup(s, type);
  if (!perform(s, type, id, value)) return false;
  if (type === "buy" && ["doctor", "pajero"].includes(id))
    add(s.flags, id === "doctor" ? "mundo" : "meat");
  if (["start", "nextDay", "reply", "buy"].includes(type)) updateMarket(s);
  if (type === "nextDay") encounter(s);
  if (!["read", "tick", "open", "toggle", "contact"].includes(type))
    updateFriends(s, type, id, value);
  referenceEvents(s, type, id, value);
  updateGroup(s, type, id, before);
  syncContacts(s);
  return true;
}
function perform(s, type, id, value) {
  if (
    s.ending ||
    s.finished ||
    (s.intro && type !== "start" && type !== "toggle")
  )
    return false;
  switch (type) {
    case "share":
      return share(s, id);
    case "shar":
    case "dan":
    case "scooter":
      return assistance(s, type, id, advance);
    case "quick":
      return quick(s, id);
    case "buy":
      if (!buy(s, id, value, advance)) return false;
      emit(s, "buy:" + id);
      break;
    case "expand":
      return expand(s, id);
    case "order":
      return order(s, id, value, advance);
    case "list":
      return list(s, id, value);
    case "withdraw":
      return withdraw(s, id);
    case "sell":
      if (!sell(s, id, value, advance)) return false;
      emit(s, "sale:" + s.chats[id].buyer.id);
      break;
    case "wait":
      return advance(s, id);
    case "finish":
      if (s.day !== game.days) return false;
      if (s.minute < game.end) advance(s, game.end - s.minute);
      s.finished = true;
      break;
    case "inspect":
      if (!inspect(s, id, value, advance)) return false;
      emit(s, "inspect:" + id + ":" + value.key);
      break;
    case "start":
      if (!s.intro) return false;
      s.intro = false;
      emit(s, "start");
      deliver(s);
      break;
    case "tick":
      deliver(s);
      break;
    case "read":
      if (!Object.hasOwn(s.chats, id)) return false;
      for (const c of Object.values(s.chats))
        if (c.npc === s.chats[id].npc) c.unread = 0;
      break;
    case "contact":
      if (!seller(id) || s.chats[id] || s.owned[id]) return false;
      if (s.people[sellerPerson(cars.find((c) => c.id === id)).npc]?.blocked)
        return false;
      enter(s, id + ".start");
      s.chats[id].person = sellerPerson(cars.find((c) => c.id === id));
      emit(s, "seller");
      break;
    case "reply":
      return reply(s, id, value);
    case "open":
      emit(s, "open:" + id);
      break;
    case "toggle":
      if (!seller(id) || s.owned[id]) return false;
      if (s.favorites.includes(id))
        s.favorites = s.favorites.filter((v) => v !== id);
      else {
        s.favorites.push(id);
        emit(s, "favorite:" + id);
      }
      break;
    case "nextDay":
      if (s.day >= game.days) return false;
      s.day++;
      s.minute = game.start;
      complete(s);
      processSales(s);
      emit(s, "day");
      break;
    default:
      return false;
  }
  return true;
}
export function awards(s, meta) {
  add(meta.endings, s.ending);
  const fresh = story.achievements.filter(
    (a) => !meta.achievements.includes(a.id) && matches(s, a.when),
  );
  for (const a of fresh) meta.achievements.push(a.id);
  return fresh;
}
