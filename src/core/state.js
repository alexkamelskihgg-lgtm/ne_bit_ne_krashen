import { openGroup, members } from "../systems/group.js";
import { cars, nodes, updateMarket } from "../systems/rotation.js";
import { updateFriends } from "../systems/friends.js";
import { recoverSales } from "../systems/sales.js";
import { importExpenses } from "../systems/garage.js";
import { act, awards } from "../systems/story.js";
import story from "../data/story.json" with { type: "json" };
import game from "../data/game.json" with { type: "json" };
import { sellerPerson, syncContacts } from "../systems/contacts.js";
const key = "nebit.campaign";
export function initial() {
  return {
    schemaVersion: 7,
    people: {},
    sequence: 0,
    anonymous: 100000,
    market: {},
    away: {},
    encounters: [],
    peopleSerial: 0,
    quests: {},
    diplomas: 0,
    parser: 0,
    owned: {},
    ledger: [],
    trades: [],
    claims: [],
    manual: 0,
    integrity: 50,
    failed: 0,
    finished: false,
    notice: "",
    checks: {},
    reports: {},
    scanFaults: [],
    intro: true,
    serial: 0,
    chats: {},
    prices: {},
    flags: [],
    events: [],
    answers: [],
    evidence: [],
    defects: [],
    actions: [],
    ending: null,
    cash: game.cash,
    minute: game.start,
    day: 1,
    reputation: game.reputation,
    capacity: game.capacity,
    garage: [],
    favorites: [],
  };
}
export function valid(s) {
  const between = (v, a, b) => Number.isSafeInteger(v) && v >= a && v <= b;
  const record = (v) =>
    v !== null && typeof v === "object" && !Array.isArray(v);
  const messages = (list, pending) =>
    Array.isArray(list) &&
    list.every(
      (m) =>
        typeof m?.text === "string" &&
        (pending ||
          (between(m.minute, game.start, game.end) &&
            between(m.day, 1, game.days))),
    );
  return (
    s?.schemaVersion === 7 &&
    record(s.people) &&
    record(s.market) &&
    record(s.away) &&
    record(s.quests) &&
    Array.isArray(s.encounters) &&
    record(s.owned) &&
    [s.trades, s.ledger, s.claims].every(Array.isArray) &&
    Object.values(s.owned).every(
      (o) =>
        record(o) &&
        [o.issues, o.repairs, o.jobs, o.contacts].every(Array.isArray),
    ) &&
    record(s.reports) &&
    record(s.checks) &&
    Array.isArray(s.scanFaults) &&
    Object.values(s.checks).every(
      (f) =>
        record(f) &&
        record(f.results) &&
        Array.isArray(f.notes) &&
        Array.isArray(f.numbers),
    ) &&
    typeof s.intro === "boolean" &&
    [s.flags, s.events, s.answers, s.evidence, s.defects, s.actions].every(
      Array.isArray,
    ) &&
    record(s.prices) &&
    Object.values(s.prices).every(Number.isFinite) &&
    (s.ending === null || Object.hasOwn(story.endings, s.ending)) &&
    Number.isSafeInteger(s.serial) &&
    record(s.chats) &&
    Object.entries(s.chats).every(
      ([id, c]) =>
        c &&
        ((id === "holdem" &&
          c.node === "group" &&
          record(c.counts) &&
          [c.history, c.pending].every(
            (a) =>
              Array.isArray(a) &&
              a.every((m) => Object.hasOwn(members, m.sender)),
          )) ||
          c.node === "friend" ||
          nodes[c.node]?.who === id ||
          (c.node === "buyer" &&
            c.buyer &&
            s.owned[c.buyer.id]?.contacts.includes(id))) &&
        messages(c.history, false) &&
        messages(c.pending, true) &&
        between(c.unread, 0, c.history.length),
    ) &&
    between(s.cash, 0, Number.MAX_SAFE_INTEGER) &&
    between(s.minute, game.start, game.end) &&
    between(s.day, 1, game.days) &&
    between(s.reputation, 0, 100) &&
    between(s.capacity, 1, 100) &&
    Array.isArray(s.garage) &&
    s.garage.length <= s.capacity &&
    Array.isArray(s.favorites) &&
    s.favorites.every((id) => typeof id === "string")
  );
}
const metaKey = "nebit.meta";
// v7 already persists flags, queues and contacts. Refresh changed profiles
// without replaying messages, replacing their IDs or resetting attitudes.
function refreshCatalog(s) {
  for (const car of cars.filter((c) =>
    ["granta", "accord", "camry"].includes(c.id),
  )) {
    const p = s.people[car.npc];
    if (!p) continue;
    const profile = sellerPerson(car);
    if (
      p.name === profile.name &&
      p.gender === profile.gender &&
      p.role === profile.role
    )
      continue;
    const patch = {
      name: profile.name,
      gender: profile.gender,
      ...(profile.role && { role: profile.role }),
    };
    Object.assign(p, patch);
    for (const c of Object.values(s.chats))
      if (c.npc === p.npc && c.person) Object.assign(c.person, patch);
  }
  const five = s.owned.five;
  if (five) {
    const issue = five.issues.find((i) => i.id === "five-1");
    if (issue && !issue.methods.includes("scan")) {
      issue.methods.push("scan");
      issue.after.scan = true;
    }
    if (five.repairs.some((r) => r.issue === "five-1"))
      (five.after ??= {}).scan = true;
  }
  if (!s.intro && !s.finished && !s.ending) updateMarket(s);
}
export function migrate(data) {
  if (data?.schemaVersion === 6) {
    const upgraded = { ...data, schemaVersion: 7 };
    if (!valid(upgraded)) throw Error();
    updateMarket(upgraded);
    openGroup(upgraded);
    return migrate(upgraded);
  }
  if ([1, 2, 3, 4, 5].includes(data?.schemaVersion)) {
    const upgraded = { ...initial(), ...data, schemaVersion: 7 };
    if (data.schemaVersion === 3) importExpenses(upgraded);
    if (data.schemaVersion >= 4) {
      upgraded.peopleSerial =
        data.peopleSerial ??
        Object.values(upgraded.chats).filter((c) => c.buyer).length;
      recoverSales(upgraded, false);
    }
    syncContacts(upgraded, data.schemaVersion);
    if (data.schemaVersion >= 4) recoverSales(upgraded);
    updateMarket(upgraded);
    if (!valid(upgraded)) throw Error();
    if (data.schemaVersion === 1) act(upgraded, "start");
    if (!upgraded.finished) updateFriends(upgraded, "load");
    openGroup(upgraded);
    refreshCatalog(upgraded);
    syncContacts(upgraded);
    return upgraded;
  }
  if (!valid(data)) throw Error();
  refreshCatalog(data);
  recoverSales(data);
  syncContacts(data);
  return data;
}
export function createStore(warn, notify = () => {}) {
  let state = initial(),
    meta = { achievements: [], endings: [] };
  function save(next) {
    state = next;
    const fresh = awards(state, meta);
    try {
      localStorage.setItem(key, JSON.stringify(state));
      localStorage.setItem(metaKey, JSON.stringify(meta));
      warn("");
    } catch {
      warn(
        "Не удалось сохранить игру. Прогресс доступен только до перезагрузки.",
      );
    }
    fresh.forEach(notify);
  }
  try {
    const saved = JSON.parse(localStorage.getItem(metaKey));
    if (Array.isArray(saved?.achievements) && Array.isArray(saved?.endings))
      meta = saved;
  } catch {
    warn("Не удалось прочитать достижения.");
  }
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) save(state);
    else {
      const data = JSON.parse(raw);
      state = migrate(data);
      if (data.schemaVersion !== 7) save(state);
    }
  } catch {
    warn(
      "Сохранение недоступно или несовместимо. Загружены начальные параметры.",
    );
  }
  function dispatch(...args) {
    const next = structuredClone(state);
    next.notice = "";
    if (!act(next, ...args)) return false;
    save(next);
    if (next.notice) notify({ icon: "🔧", title: next.notice, info: true });
    return true;
  }
  return {
    get state() {
      return state;
    },
    get meta() {
      return meta;
    },
    reset() {
      save(initial());
    },
    toggle(id) {
      dispatch("toggle", id);
    },
    dispatch,
  };
}
