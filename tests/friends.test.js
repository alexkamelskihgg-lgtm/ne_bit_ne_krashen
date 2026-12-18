import test from "node:test";
import assert from "node:assert/strict";
import { initial, migrate } from "../src/core/state.js";
import { act } from "../src/systems/story.js";
const run = (s, ...args) => assert.ok(act(s, ...args), args.join(" "));
function start(day) {
  const s = initial();
  run(s, "start");
  for (let n = 0; n < 6; n++) run(s, "tick");
  while (s.day < day) run(s, "nextDay");
  return s;
}
const reply = (s, w, k = "yes") => run(s, "reply", w, "side-" + k);
test("Парсер, побочный заказ и сохранение этапов", () => {
  let s = start(7);
  reply(s, "rus");
  assert.equal(s.parser, 1);
  reply(s, "rus", "fix");
  assert.equal(s.parser, 2);
  reply(s, "rus", "upgrade");
  assert.equal(s.parser, 3);
  reply(s, "shar");
  run(s, "shar", "sera");
  s = migrate(JSON.parse(JSON.stringify(s)));
  reply(s, "shar", "ok");
  run(s, "shar", "sera");
  run(s, "shar", "corolla");
  assert.equal(s.quests.shar.status, "done");
  assert.equal(s.cash, 850000);
});
test("Совместный ремонт и печать только декора", () => {
  const s = start(7);
  run(s, "buy", "corolla", 495000);
  for (const key of ["left", "cabin"]) run(s, "inspect", "corolla", { key });
  reply(s, "igor");
  reply(s, "igor", "print:corolla");
  run(s, "wait", 280);
  reply(s, "igor", "collect");
  assert.ok(
    !act(s, "order", "corolla", { issue: "corolla-Кузов", method: "printed" }),
  );
  run(s, "order", "corolla", { issue: "corolla-Декор", method: "printed" });
  reply(s, "dima");
  const cash = s.cash;
  run(s, "order", "corolla", { issue: "corolla-Кузов", method: "dima" });
  assert.equal(cash - s.cash, 4840);
  assert.equal(s.print.stage, "used");
});
test("Вклад и возврат, доля только от положительной прибыли", () => {
  for (const price of [450000, 550000]) {
    const s = start(5);
    reply(s, "vov");
    reply(s, "vov", "deal");
    assert.equal(s.cash, 1100000);
    assert.ok(!act(s, "reply", "vov", "side-deal"));
    run(s, "buy", "corolla", 495000);
    run(s, "list", "corolla", {
      price,
      text: "Машина",
      template: "short",
      disclosed: [],
      negotiable: true,
    });
    run(s, "wait", 120);
    const k = s.owned.corolla.contacts[0];
    run(s, "reply", k, "truth");
    run(s, "reply", k, "accept");
    const amount = s.chats[k].buyer.offer;
    run(s, "sell", k, amount);
    reply(s, "vov", "return");
    assert.equal(
      s.cash,
      850000 +
        amount -
        495000 -
        Math.floor(Math.max(0, amount - 495000) * 0.25),
    );
    assert.equal(s.quests.vov.status, "done");
  }
});
test("Второе мнение, планы Кати, лимит подработок", () => {
  const s = start(5);
  reply(s, "dan");
  run(s, "contact", "sera");
  for (let i = 0; i < 4; i++) run(s, "tick");
  run(s, "reply", "sera", "visit");
  for (let i = 0; i < 4; i++) run(s, "tick");
  run(s, "inspect", "sera", { key: "travel" });
  const t = s.minute;
  run(s, "dan", "sera");
  assert.equal(s.minute, t + 30);
  assert.ok(!act(s, "dan", "sera"));
  run(s, "buy", "sera", 820000);
  reply(s, "katya");
  reply(s, "katya", "love");
  assert.ok(s.flags.includes("lovePlans"));
  reply(s, "alex");
  for (let n = 0; n < 3; n++) {
    run(s, "nextDay");
    reply(s, "alex", "work");
  }
  run(s, "nextDay");
  assert.ok(!act(s, "reply", "alex", "side-work"));
  assert.equal(s.cash, 90000);
});
test("Просрочка вклада, единственная отсрочка, отказ от задания и истечение срока", () => {
  const s = start(7);
  reply(s, "shar");
  reply(s, "igor", "no");
  reply(s, "vov");
  reply(s, "vov", "deal");
  while (s.day < 15) run(s, "nextDay");
  reply(s, "vov", "extend");
  while (s.day < 19) run(s, "nextDay");
  assert.equal(s.quests.shar.status, "failed");
  assert.equal(s.quests.igor.status, "declined");
  assert.ok(!act(s, "reply", "vov", "side-extend"));
  reply(s, "vov", "return");
  assert.equal(s.cash, 850000);
});
