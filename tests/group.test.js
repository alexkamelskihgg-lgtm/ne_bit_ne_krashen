import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { initial, migrate, valid } from "../src/core/state.js";
import { act, options, awards } from "../src/systems/story.js";
import { members, beforeGroup, updateGroup } from "../src/systems/group.js";
import { cars, active, updateMarket } from "../src/systems/rotation.js";
import { ids, conversations } from "../src/systems/contacts.js";
import script from "../src/data/group.json" with { type: "json" };
const run = (s, ...a) => assert.ok(act(s, ...a), a.join(" "));
const reload = (s) => migrate(JSON.parse(JSON.stringify(s)));
function start() {
  const s = initial();
  run(s, "start");
  return s;
}
function flush(s) {
  for (let i = 0; i < 60 && s.chats.holdem.pending.length; i++) run(s, "tick");
  assert.equal(s.chats.holdem.pending.length, 0);
}
test("Группа не создаёт NPC, личные чаты v6 и очередь v7 сохраняются", () => {
  const s = start();
  delete s.chats.holdem;
  s.schemaVersion = 6;
  const old = structuredClone(s);
  const a = reload(s);
  assert.equal(a.schemaVersion, 7);
  assert.deepEqual(a.chats.alex, old.chats.alex);
  assert.deepEqual(a.people, old.people);
  assert.equal(conversations(a).length, Object.keys(old.chats).length + 1);
  const b = reload(a);
  flush(b);
  flush(a);
  assert.deepEqual(a.chats.holdem, b.chats.holdem);
  const unread = a.chats.alex.unread;
  run(a, "read", "holdem");
  assert.equal(a.chats.holdem.unread, 0);
  assert.equal(a.chats.alex.unread, unread);
  const option = options(a, "holdem")[0];
  run(a, "reply", "holdem", option.id);
  flush(a);
  assert.equal(a.minute, 540);
  assert.equal(act(a, "reply", "holdem", option.id), false);
  assert.ok(a.chats.holdem.history.some((m) => m.sender === ids.vov));
  a.chats.holdem.history[0].sender = ids.katya;
  assert.equal(valid(a), false);
});
test("Карточка цитируется, цена фиксируется, скрытые проверки не влияют на совет", () => {
  const a = start(),
    b = start();
  b.checks.sera = {
    results: {},
    known: { unknown: true },
    notes: [],
    numbers: [],
  };
  for (const s of [a, b]) {
    s.prices.sera = 512345;
    assert.equal(act(s, "share", "lot30"), false);
    run(s, "share", "sera");
    s.prices.sera = 400000;
    flush(s);
    const h = s.chats.holdem.history;
    const i = h.findIndex((m) => m.link === "sera");
    assert.equal(h[i].price, 512345);
    assert.equal(h[i + 1].quote, i);
    assert.equal(h[i + 1].sender, ids.shar);
    assert.equal(s.minute, 540);
  }
  assert.deepEqual(a.chats.holdem.history, b.chats.holdem.history);
});
test("30 дней без ответа, цитаты, однократное открытие истории Данича", () => {
  let s = start();
  const meta = { achievements: [], endings: [] };
  while (s.day < 30) {
    run(s, "nextDay");
    s = reload(s);
  }
  flush(s);
  const h = s.chats.holdem.history;
  for (let d = 1; d <= 30; d++)
    assert.equal(
      h.filter((m) => m.chain === "day" + d && m.day === d).length,
      script.days[d - 1].lines.length,
    );
  assert.ok(
    h.every((m, i) => members[m.sender] && (m.quote === null || m.quote < i)),
  );
  assert.ok(!awards(s, meta).some((a) => a.id === "condensed"));
  run(s, "read", "holdem");
  assert.ok(awards(s, meta).some((a) => a.id === "condensed"));
  assert.deepEqual(awards(reload(s), meta), []);
});
test("Реакция на чистую прибыль и убыток берёт точные суммы после расчёта", () => {
  for (const amount of [141257, -120150, 0]) {
    const s = start(),
      before = beforeGroup(s, "sell");
    s.trades.push({ id: "passat", type: "sale", profit: amount });
    updateGroup(s, "sell", "buyer", before);
    flush(s);
    const messages = s.chats.holdem.history.filter((m) =>
      ["big", "loss"].includes(m.chain),
    );
    if (!amount) {
      assert.equal(messages.length, 0);
      continue;
    }
    assert.ok(messages[0].text.includes("Volkswagen Passat"));
    assert.ok(
      messages[0].text.includes(Math.abs(amount).toLocaleString("ru-RU")),
    );
    const a = reload(s);
    run(a, "tick");
    assert.deepEqual(a.chats.holdem.history, s.chats.holdem.history);
  }
});
test("Все ветки и варианты используют только участников беседы и существующие цитаты", () => {
  const chains = [
    ...script.days,
    ...Object.values(script.events).flat(),
    ...Object.values(script.cards).flat(),
  ];
  assert.ok(chains.length >= 40);
  for (const chain of chains)
    for (const lines of [chain.lines, chain.answer ?? []])
      lines.forEach(({ quote, who }, i) => {
        assert.ok(who === "me" || members[ids[who]], who);
        if (quote !== undefined) assert.ok(quote >= 0 && quote < i);
      });
});
test("Ежедневно есть две отсылки, бюджетный и обычный рынок, нет дублей и ранней AE86", () => {
  const s = start();
  for (let d = 1; d <= 30; d++) {
    if (d > 1) run(s, "nextDay");
    const pool = cars.filter((c) => active(s, c));
    assert.equal(new Set(pool.map((c) => c.id)).size, pool.length);
    assert.ok(pool.filter((c) => c.tag).length >= 2);
    assert.ok(pool.some((c) => !c.tag));
    assert.ok(pool.some((c) => c.price <= 350000));
    if (d < 17) assert.ok(!pool.some((c) => c.id === "trueno"));
    const snapshot = structuredClone(s.market);
    updateMarket(s);
    assert.deepEqual(s.market, snapshot);
  }
  const a = start();
  run(a, "buy", "logan", cars.find((c) => c.id === "logan").price);
  assert.ok(cars.filter((c) => c.tag && active(a, c)).length >= 2);
});
test("Локальные WebP уникальны для каждого объявления", () => {
  const files = new Set();
  for (const c of cars) {
    const buffer = readFileSync(
      new URL("../public/assets/cars/" + c.id + ".webp", import.meta.url),
    );
    assert.equal(buffer.toString("ascii", 8, 12), "WEBP");
    files.add(buffer.toString("base64"));
  }
  assert.equal(files.size, cars.length);
});
test("Явные события обмана и провала ремонта отделены от подозрений и повторных проверок", () => {
  const s = start();
  const before = beforeGroup(s, "inspect");
  s.flags.push("fraudConfirmed", "repairFailed");
  updateGroup(s, "inspect", "rio", before);
  flush(s);
  const g = s.chats.holdem;
  assert.deepEqual(g.counts, { fraud: 1, failed: 1 });
  run(s, "nextDay");
  run(s, "tick");
  assert.deepEqual(g.counts, { fraud: 1, failed: 1 });
});
