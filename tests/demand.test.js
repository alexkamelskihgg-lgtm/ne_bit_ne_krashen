import { asking } from "../src/systems/garage.js";
import test from "node:test";
import assert from "node:assert/strict";
import { initial, migrate } from "../src/core/state.js";
import { act } from "../src/systems/story.js";
const run = (s, ...args) => assert.ok(act(s, ...args), args.join(" "));
function start() {
  const s = initial();
  run(s, "start");
  run(s, "buy", "corolla", 495000);
  return s;
}
const list = (s, price) =>
  run(s, "list", "corolla", {
    price,
    disclosed: [],
    template: "short",
    text: "Авто",
    negotiable: true,
  });
test("30 дней, отказы, переоценка, сохранение и продажа в финале", () => {
  let s = start();
  list(s, 500000);
  for (let day = 1; day <= 30; day++) {
    const before = s.owned.corolla.contacts.length;
    if (day === 6) {
      list(s, 2000000);
      run(s, "wait", 120);
      assert.equal(s.owned.corolla.contacts.length, before);
      list(s, 490000);
    }
    run(s, "wait", 120);
    let active = s.owned.corolla.contacts.filter((k) => !s.chats[k].closed);
    assert.ok(active.length, "day " + day);
    assert.equal(
      new Set(active.map((k) => s.chats[k].person.name)).size,
      active.length,
    );
    if (day < 30) {
      for (const k of active) run(s, "reply", k, "reject");
      run(s, "nextDay");
      s = migrate(JSON.parse(JSON.stringify(s)));
    } else {
      const k = active[0];
      run(s, "reply", k, "truth");
      if (s.chats[k].buyer.stage === "inspect") run(s, "reply", k, "allow");
      if (s.chats[k].buyer.stage === "found") run(s, "reply", k, "admit");
      run(s, "reply", k, "accept");
      run(s, "sell", k, s.chats[k].buyer.offer);
      assert.equal(s.garage.length, 0);
    }
  }
});
test("Зависшие часы v4, резервный выкуп и идемпотентность", () => {
  const s = start();
  list(s, 490000);
  run(s, "wait", 120);
  s.day = 9;
  s.schemaVersion = 4;
  const o = s.owned.corolla;
  o.ad.next = 999999;
  const first = o.contacts[0];
  delete s.chats[first].buyer.expires;
  const fixed = migrate(s);
  assert.ok(fixed.chats[first].closed);
  assert.ok(o.contacts.length > 1);
  const count = o.contacts.length;
  migrate(fixed);
  assert.equal(o.contacts.length, count);
  run(s, "quick", "corolla");
  const k = o.contacts.at(-1),
    price = s.chats[k].buyer.offer;
  assert.ok(price < 490000);
  run(s, "reply", k, "accept");
  run(s, "sell", k, price);
  assert.ok(!act(s, "sell", k, price));
});
test("Лиза, извинение и согласование рода", () => {
  const s = start();
  list(s, 500000);
  run(s, "wait", 120);
  const k = s.owned.corolla.contacts[0];
  for (const id of ["truth", "snap", "sorry", "accept"]) run(s, "reply", k, id);
  assert.match(s.chats[k].history.at(-1).text, /Готова/);
});
test("Конфликт не закрывает объявление, другие покупатели приходят после блокировки", () => {
  const s = start();
  list(s, 500000);
  run(s, "wait", 120);
  const o = s.owned.corolla,
    k = o.contacts[0];
  run(s, "reply", k, "truth");
  run(s, "reply", k, "snap");
  run(s, "reply", k, "insult");
  assert.ok(s.chats[k].blocked);
  assert.ok(!act(s, "reply", k, "sorry"));
  assert.equal(s.reputation, 49);
  run(s, "nextDay");
  assert.ok(o.contacts.some((id) => !s.chats[id].closed));
});
test("Каждые два часа нового дня учитываются после пропуска, без дублей при загрузке", () => {
  const s = start();
  list(s, 490000);
  run(s, "nextDay");
  const n = s.owned.corolla.contacts.length;
  assert.equal(n, 3);
  assert.equal(migrate(s).owned.corolla.contacts.length, n);
});

test("Повторные покупки и перепродажи вплоть до дня 30 без сброса капитала", () => {
  let s = initial();
  run(s, "start");
  const days = [1, 6, 12, 18, 24, 30];
  for (const day of days) {
    while (s.day < day) run(s, "nextDay");
    const id = day === 1 ? "corolla" : "lot" + day;
    run(s, "buy", id, asking(s, id));
    run(s, "list", id, {
      price: 530000,
      disclosed: [],
      template: "short",
      text: "Авто",
      negotiable: true,
    });
    run(s, "wait", 240);
    const k = s.owned[id].contacts[0];
    run(s, "reply", k, "truth");
    const b = s.chats[k].buyer;
    if (b.stage === "inspect") run(s, "reply", k, "allow");
    if (b.stage === "found") run(s, "reply", k, "admit");
    run(s, "reply", k, "accept");
    run(s, "sell", k, b.offer);
    assert.ok(s.owned[id].sold);
    s = migrate(JSON.parse(JSON.stringify(s)));
  }
  assert.equal(s.trades.filter((t) => t.type === "sale").length, 6);
  assert.equal(s.cash, 850000 + s.ledger.reduce((a, t) => a + t.amount, 0));
});
