import test from "node:test";
import assert from "node:assert/strict";
import { initial, createStore, migrate } from "../src/core/state.js";
import { act, options, emit, matches, advance } from "../src/systems/story.js";
import game from "../src/data/game.json" with { type: "json" };
function campaign() {
  const s = initial();
  act(s, "start");
  flush(s);
  return s;
}
function flush(s) {
  for (
    let i = 0;
    i < 30 && Object.values(s.chats).some((c) => c.pending.length);
    i++
  )
    act(s, "tick");
}
function answer(s, who, id) {
  assert.ok(act(s, "reply", who, id), who + ":" + id);
  flush(s);
}
function refuse() {
  const s = campaign();
  answer(s, "alex", "diploma");
  answer(s, "alex", "no");
  assert.equal(s.ending, null);
  return s;
}
test("Миграция v1 сохраняет рынок и запускает переписки один раз", () => {
  const old = {
    schemaVersion: 1,
    cash: 450000,
    day: 4,
    minute: 610,
    reputation: 30,
    capacity: 3,
    garage: [],
    favorites: ["sera"],
  };
  const s = migrate(old);
  assert.equal(s.intro, false);
  assert.equal(s.cash, 450000);
  assert.deepEqual(s.favorites, ["sera"]);
  assert.equal(s.day, 4);
  assert.equal(act(s, "start"), false);
  const copy = migrate(structuredClone(s));
  flush(copy);
  assert.equal(copy.chats.alex.unread, 4);
  assert.equal(copy.chats.katya.unread, 2);
  assert.equal(copy.minute, 610);
});
test("Отказ, просмотр и избранное, сообщение Кате, второй отказ и Дота", () => {
  const s = refuse();
  act(s, "open", "sera");
  act(s, "toggle", "sera");
  answer(s, "katya", "save");
  answer(s, "alex", "decline");
  assert.equal(s.ending, null);
  answer(s, "alex", "dota");
  assert.equal(s.ending, "00");
  assert.equal(s.minute, 540);
  assert.equal(s.cash, 850000);
  assert.equal(act(s, "reply", "alex", "dota"), false);
});
test("Перестановки, чужая машина, покупка и второй день блокируют финал", () => {
  for (const scenario of ["reverse", "other", "owned", "day", "early"]) {
    const s = refuse();
    if (scenario === "day") act(s, "nextDay");
    if (scenario === "owned") s.garage.push("sera");
    if (scenario === "early") answer(s, "katya", "save");
    if (scenario === "reverse") act(s, "toggle", "sera");
    act(s, "open", scenario === "other" ? "passat" : "sera");
    act(s, "toggle", "sera");
    if (scenario !== "early") answer(s, "katya", "save");
    assert.equal(act(s, "reply", "alex", "decline"), false);
    assert.equal(act(s, "reply", "alex", "dota"), false);
    assert.equal(s.ending, null);
  }
});
test("Контекст, запрет повтора и одна оплата на продавца в день", () => {
  const s = campaign();
  for (const id of ["passat", "corolla"]) act(s, "contact", id);
  flush(s);
  assert.equal(act(s, "reply", "passat", "more"), false);
  assert.equal(s.minute, 540);
  answer(s, "passat", "owners");
  assert.ok(options(s, "passat").some((o) => o.id === "more"));
  answer(s, "passat", "deal");
  assert.equal(act(s, "reply", "passat", "deal"), false);
  assert.equal(s.chats.passat.attitude, 1);
  assert.deepEqual(s.prices, { passat: 540000 });
  assert.equal(s.minute, 555);
  answer(s, "corolla", "docs");
  assert.equal(s.minute, 570);
  assert.deepEqual(s.evidence, ["corolla-service"]);
  act(s, "nextDay");
  answer(s, "passat", "more");
  assert.equal(s.minute, 555);
});
test("Условия, события времени, однократность и лимиты", () => {
  const s = campaign();
  const rule = {
    id: "visit",
    when: { day: 1, minute: 560, cash: 100, defect: "rust" },
    effects: { attitude: 1, action: "inspect" },
    who: "alex",
  };
  s.defects.push("rust");
  assert.ok(!matches(s, rule.when));
  advance(s, 20);
  emit(s, "clock", [rule]);
  emit(s, "clock", [rule]);
  assert.equal(s.chats.alex.attitude, 1);
  assert.ok(matches(s, { action: "inspect", event: "visit" }));
  assert.ok(!advance(s, game.end));
  s.day = 30;
  assert.ok(!act(s, "nextDay"));
});
test("Перезагрузка во время ответа не дублирует награды, цены и историю", (t) => {
  const data = new Map(),
    notes = [];
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k) => data.get(k) ?? null,
      setItem: (k, v) => data.set(k, v),
    },
  });
  t.after(() => delete globalThis.localStorage);
  const load = () =>
    createStore(
      (message) => {
        if (message) assert.fail(message);
      },
      (a) => notes.push(a.id),
    );
  let store = load();
  const send = (...args) => store.dispatch(...args);
  const wait = () => {
    for (let i = 0; i < 10; i++) send("tick");
  };
  send("start");
  wait();
  send("reply", "alex", "listen");
  wait();
  send("reply", "alex", "yes");
  send("contact", "sera");
  wait();
  send("reply", "sera", "tech");
  wait();
  send("reply", "sera", "deal");
  store = load();
  wait();
  assert.equal(store.state.minute, 555);
  assert.equal(store.state.prices.sera, 795000);
  assert.equal(store.state.chats.sera.attitude, 1);
  assert.equal(store.state.chats.sera.history.filter((m) => m.out).length, 2);
  assert.deepEqual(notes, ["business", "hello"]);
  store.reset();
  assert.deepEqual(load().meta.achievements, notes);
  assert.deepEqual(load().state, initial());
});
test("Вложения доступны только после нужного ответа или доказательства", () => {
  const s = campaign();
  answer(s, "alex", "later");
  answer(s, "alex", "doubt");
  answer(s, "alex", "yes");
  assert.equal(act(s, "reply", "alex", "picture"), false);
  assert.equal(act(s, "reply", "alex", "papers"), false);
  answer(s, "alex", "share");
  answer(s, "alex", "picture");
  act(s, "contact", "corolla");
  flush(s);
  answer(s, "corolla", "docs");
  answer(s, "alex", "papers");
  assert.ok(s.chats.alex.history.some((m) => m.out && m.document));
  assert.equal(s.minute, 555);
});
