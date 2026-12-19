import test from "node:test";
import assert from "node:assert/strict";
import { initial, migrate, valid } from "../src/core/state.js";
import { act, options, awards } from "../src/systems/story.js";
import {
  active,
  cars,
  vehicles,
  updateMarket,
} from "../src/systems/rotation.js";
import { asking, equity } from "../src/systems/garage.js";
import { candidate, talk } from "../src/systems/people.js";
import refs from "../src/data/references.json" with { type: "json" };
import guests from "../src/data/guests.json" with { type: "json" };
import story from "../src/data/story.json" with { type: "json" };
const run = (s, ...args) => assert.ok(act(s, ...args), args.join(" "));
const reload = (s) => migrate(JSON.parse(JSON.stringify(s)));
const car = (id) => cars.find((c) => c.id === id);
function start(id) {
  const s = initial();
  s.day = car(id).from;
  run(s, "start");
  return s;
}
function flush(s) {
  for (
    let i = 0;
    i < 30 && Object.values(s.chats).some((c) => c.pending.length);
    i++
  )
    run(s, "tick");
  assert.ok(valid(s));
}
function reply(s, id, k) {
  run(s, "reply", id, k);
  flush(s);
}
test("Две разные категории ежедневно, без повторных продаж и потери встреч", () => {
  let s = start("logan");
  const seen = new Set();
  for (let d = 1; d <= 30; d++) {
    const pool = cars.filter((c) => c.tag && active(s, c));
    assert.equal(pool.length, 2, "день " + d);
    assert.equal(new Set(pool.map((c) => c.tag)).size, 2, "день " + d);
    for (const c of pool) seen.add(c.id);
    assert.deepEqual(reload(s).market, s.market);
    if (d < 30) run(s, "nextDay");
  }
  assert.equal(seen.size, Object.keys(refs).length);
  s = start("logan");
  run(s, "contact", "logan");
  run(s, "nextDay");
  assert.ok(active(s, car("logan")));
  run(s, "buy", "seven", asking(s, "seven"));
  s.market.t4.status = "sold";
  updateMarket(s);
  assert.ok(!active(s, car("seven")) && !active(s, car("t4")));
});
test("Ветки отсылок доступны после нужного действия и не повторяются", () => {
  for (const [id, r] of Object.entries(refs)) {
    const s = start(id);
    run(s, "contact", id);
    flush(s);
    const has = (k) => options(s, id).some((x) => x.id === k);
    assert.ok(!has("detail") && !has("follow"), id);
    reply(s, id, "tech");
    if (r.requires) {
      assert.ok(!has("detail"));
      if (r.requires === "number") reply(s, id, "vin");
      else {
        reply(s, id, "visit");
        run(s, "inspect", id, { key: "travel" });
        run(s, "inspect", id, { key: r.requires });
      }
    }
    assert.ok(has("detail"), id);
    reply(s, id, "detail");
    assert.ok(has("follow"));
    reply(s, id, "follow");
    assert.ok(!has("follow"));
    assert.equal(s.chats[id].history.at(-1).text, r.dialogue[1][1]);
    assert.ok(s.flags.includes("seen:" + id));
    for (const [k, a] of Object.entries({
      a8: "power",
      third: "third",
      t4: "cook",
    }))
      if (id === k) assert.ok(s.flags.includes("ref:" + a));
  }
});
test("Электрика, пуск и повторная проверка после ремонта", () => {
  for (const id of ["gazelle", "five", "gti"]) {
    const s = start(id);
    run(s, "buy", id, asking(s, id));
    const check = (key) => run(s, "inspect", id, { key });
    check("scan");
    assert.ok(s.checks[id].scan.codes.length);
    if (id === "gazelle") assert.ok(s.flags.includes("ref:sockets"));
    if (id === "gti") {
      check("start");
      assert.match(s.checks[id].results.start.text, /второй/);
    }
    run(s, "order", id, {
      issue: vehicles[id].issues[0].id,
      method: "service",
    });
    run(s, "nextDay");
    if (s.owned[id].jobs.length) run(s, "wait", 120);
    check("scan");
    assert.deepEqual(s.checks[id].scan.codes, []);
    assert.equal(s.checks[id].scan.volts.at(-1), 14);
    assert.ok(s.flags.includes("ref:factory"));
  }
});
test("Вклад не даёт миллион, возврат долга не меняет собственный капитал", () => {
  const s = start("logan");
  s.loan = { principal: 250000, rate: 0.25, due: 8 };
  s.cash += 250000;
  run(s, "wait", 10);
  assert.equal(equity(s), 850000);
  assert.ok(!s.flags.includes("ref:dynasty"));
  run(s, "buy", "logan", asking(s, "logan"));
  assert.equal(equity(s), 850000);
  s.cash += 150000;
  run(s, "wait", 10);
  assert.ok(s.flags.includes("ref:dynasty"));
  s.cash -= 250000;
  s.loan.paid = true;
  assert.equal(equity(s), 1000000);
  const meta = { achievements: [], endings: [] };
  assert.ok(awards(s, meta).some((a) => a.id === "dynasty"));
  assert.deepEqual(awards(reload(s), meta), []);
});
test("Гости сохраняют ID, бюджет, стиль и блокировку", () => {
  const s = start("logan");
  assert.equal(new Set(guests.map((g) => g.npc)).size, guests.length);
  for (const [i, g] of guests.entries()) {
    s.peopleSerial = 6 + 3 * i;
    const p = candidate(s, 0, "logan");
    assert.equal(p.npc, g.npc);
    assert.equal(p.budget, g.budget);
    assert.equal(talk({ person: p }, "offer"), g.offer);
    s.people[p.npc] = { ...p, blocked: true };
    assert.notEqual(candidate(s, 0, "logan").npc, p.npc);
  }
});
test("Обсуждения машин идут в группу, Катя пишет лично, награда за прочтение", () => {
  for (const [id, ref] of Object.entries(refs)) {
    if (!ref.lines) continue;
    const s = start(id);
    run(s, "share", id);
    flush(s);
    const n = s.chats.holdem.history.filter((m) => m.chain === "ref-" + id);
    assert.equal(n.length, ref.lines.length);
    assert.ok(n.every((m) => m.sender !== 2));
    if (ref.private)
      assert.equal(
        s.chats.katya.history.filter((m) => m.text === ref.private).length,
        1,
      );
    run(s, "read", "holdem");
    if (id === "g35") assert.ok(s.flags.includes("ref:king"));
    run(s, "share", id);
    flush(s);
    assert.equal(
      s.chats.holdem.history.filter((m) => m.chain === "ref-" + id).length,
      n.length,
    );
  }
});
test("Повторные открытия не увеличивают счётчик. Все достижения уникальны", () => {
  const s = start("logan");
  for (let i = 0; i < 15; i++) run(s, "open", "logan");
  assert.equal(s.flags.filter((f) => f.startsWith("seen:")).length, 1);
  for (let d = 1; d <= 20; d++) {
    for (const c of cars.filter((c) => c.tag && active(s, c))) {
      run(s, "share", c.id);
      flush(s);
    }
    run(s, "read", "holdem");
    run(s, "nextDay");
  }
  assert.ok(s.flags.includes("ref:divine"));
  const all = story.achievements;
  assert.equal(new Set(all.map((a) => a.id)).size, all.length);
  assert.equal(new Set(all.map((a) => a.title)).size, all.length);
});
test("322 использует одну историю в обеих ролях, включая сохранение 5.2", () => {
  const s = start("granta");
  run(s, "contact", "granta");
  flush(s);
  const person = s.people[529];
  person.name = "Олеся";
  delete person.role;
  const restored = reload(s);
  assert.equal(restored.people[529].name, "322");
  assert.deepEqual(restored.chats.granta.history, s.chats.granta.history);
  run(restored, "buy", "corolla", 495000);
  run(restored, "list", "corolla", {
    text: "Продам",
    template: "short",
    price: 450000,
    disclosed: [],
    negotiable: true,
  });
  restored.peopleSerial = 15;
  run(restored, "wait", 120);
  const k = restored.owned.corolla.contacts[0];
  assert.equal(restored.chats[k].npc, 529);
  reply(restored, k, "truth");
  assert.match(restored.chats[k].history.at(-1).text, /Посчитала/);
  reply(restored, k, "accept");
  run(restored, "sell", k, restored.chats[k].buyer.offer);
  assert.ok(restored.flags.includes("ref:solo"));
  assert.equal(
    Object.values(reload(restored).people).filter((p) => p.name === "322")
      .length,
    1,
  );
});
