import test from "node:test";
import assert from "node:assert/strict";
import { initial, migrate } from "../src/core/state.js";
import { act, options } from "../src/systems/story.js";
import { conversations } from "../src/systems/contacts.js";
const run = (s, ...a) => assert.ok(act(s, ...a), a.join(" "));
function start() {
  const s = initial();
  run(s, "start");
  return s;
}
function tick(s) {
  for (let i = 0; i < 6; i++) run(s, "tick");
}
test("Документы и контекст продавцов", () => {
  const s = start();
  for (const id of ["corolla", "focus"]) {
    run(s, "contact", id);
    tick(s);
    assert.ok(
      !options(s, id).some((o) => ["snap", "joke", "sorry"].includes(o.id)),
    );
    run(s, "reply", id, "papers3");
    tick(s);
    assert.equal(
      s.chats[id].history.at(-1).text,
      "Держите, личные данные закрыл" + (id === "corolla" ? "а" : "") + ".",
    );
  }
});
function two() {
  const s = start();
  s.cash = 1500000;
  for (const [id, p] of [
    ["focus", 645000],
    ["corolla", 495000],
  ]) {
    run(s, "buy", id, p);
    run(s, "list", id, {
      price: 490000,
      text: "Машина",
      template: "short",
      disclosed: [],
      negotiable: true,
    });
  }
  run(s, "wait", 120);
  return s;
}
test("Две машины в одной истории, отдельные цены и ответы", () => {
  const s = two(),
    a = s.owned.focus.contacts[0],
    b = s.owned.corolla.contacts[0];
  assert.equal(s.chats[a].npc, s.chats[b].npc);
  const g = conversations(s).find((g) => g.key === b);
  assert.equal(g.unread, 2);
  assert.equal(g.messages.length, 2);
  run(s, "read", a);
  assert.equal(s.chats[b].unread, 0);
  run(s, "reply", b, "truth");
  assert.equal(s.chats[a].buyer.stage, "question");
  assert.equal(s.chats[b].buyer.stage, "offer");
  assert.ok(!act(s, "reply", a, "accept"));
});
test("Миграция объединяет подтверждённые ID, разделяет тёзок и не повторяет платежи", () => {
  for (const same of [true, false]) {
    const s = two(),
      a = s.owned.focus.contacts[0],
      b = s.owned.corolla.contacts[0];
    s.schemaVersion = 5;
    delete s.people;
    for (const c of Object.values(s.chats)) {
      delete c.npc;
      delete c.indexed;
      if (c.person) delete c.person.npc;
    }
    if (same) s.chats[b].person.serial = s.chats[a].person.serial;
    else s.chats[b].person.role = "Другая роль";
    const t = migrate(s),
      u = migrate(JSON.parse(JSON.stringify(t)));
    assert.equal(u.chats[a].npc === u.chats[b].npc, same);
    assert.equal(u.cash, s.cash);
    assert.deepEqual(u.ledger, s.ledger);
  }
});
test("Повтор вопроса и капча Константина без повторного эффекта", () => {
  const s = two();
  run(s, "wait", 120);
  const k = Object.keys(s.chats).find((k) => s.chats[k].npc === 101);
  assert.ok(options(s, k).some((o) => o.id === "recipe"));
  run(s, "reply", k, "recipe");
  assert.ok(s.flags.includes("constantinLead"));
  assert.match(s.chats[k].history.at(-2).text, /Творог/);
  assert.ok(!act(s, "reply", k, "recipe"));
  run(s, "reply", k, "truth");
});
test("Ярмарка, два документа, пять отказов и временный MMR", () => {
  const s = start();
  tick(s);
  while (s.day < 21) {
    run(s, "nextDay");
    if (s.day === 2)
      for (const k of ["yes", "fix"]) run(s, "reply", "rus", "side-" + k);
    if (s.day % 4 === 0) run(s, "reply", "katya", "side-pass");
    if (s.day === 10) {
      run(s, "reply", "igor", "side-date");
      for (const id of ["focus", "corolla"]) {
        run(s, "contact", id);
        tick(s);
        run(s, "reply", id, "papers3");
        tick(s);
      }
    }
  }
  assert.equal(s.mmrDay, 8);
  assert.equal(s.refusals, 5);
  assert.ok(s.flags.includes("fair") && s.flags.includes("busy"));
  assert.match(
    s.chats.igor.history.find((m) => m.document).document,
    /30 февраля/,
  );
});
test("Продавец возвращается покупателем в свою переписку", () => {
  const s = start();
  s.cash = 1500000;
  run(s, "contact", "corolla");
  tick(s);
  run(s, "buy", "corolla", 495000);
  run(s, "buy", "focus", 645000);
  s.peopleSerial = 16;
  run(s, "list", "focus", {
    price: 430000,
    text: "Машина",
    template: "short",
    disclosed: [],
    negotiable: true,
  });
  run(s, "wait", 120);
  const k = s.owned.focus.contacts[0];
  assert.equal(s.chats[k].npc, s.chats.corolla.npc);
  assert.match(s.chats[k].history[0].text, /сама ищу/);
  assert.equal(conversations(s).find((g) => g.key === k).sessions.length, 2);
});
test("После блокировки повторный подбор пропускает заблокированного покупателя", () => {
  const s = two(),
    k = s.owned.focus.contacts[0];
  for (const key of ["truth", "snap", "insult"]) run(s, "reply", k, key);
  assert.ok(s.chats[s.owned.corolla.contacts[0]].closed);
  s.peopleSerial = 0;
  run(s, "list", "focus", {
    price: 400000,
    text: "Машина",
    template: "short",
    disclosed: [],
    negotiable: true,
  });
  run(s, "wait", 120);
  assert.notEqual(s.chats[s.owned.focus.contacts.at(-1)].npc, s.chats[k].npc);
});
