import test from "node:test";
import assert from "node:assert/strict";
import { initial, migrate, createStore, valid } from "../src/core/state.js";
import { act, options, awards } from "../src/systems/story.js";
import { file, quote, zones } from "../src/systems/inspection.js";
import vehicles from "../src/data/vehicles.json" with { type: "json" };
const inspect = (s, id, key, code) => act(s, "inspect", id, { key, code });
function flush(s) {
  for (let i = 0; i < 10; i++) act(s, "tick");
}
function reply(s, id, key) {
  assert.ok(act(s, "reply", id, key), key);
  flush(s);
}
function start(id) {
  const s = initial();
  act(s, "start");
  act(s, "contact", id);
  flush(s);
  return s;
}
function visit(id) {
  const s = start(id);
  reply(s, id, "visit");
  assert.ok(inspect(s, id, "travel"));
  return s;
}
const can = (s, id, key) => options(s, id).some((o) => o.id === key);
test("VIN после уточнения, покупка по номеру и защита от повторной оплаты", () => {
  const id = "passat",
    s = start(id),
    vin = vehicles[id].vin;
  assert.ok(!inspect(s, id, "report", vin));
  reply(s, id, "vin");
  assert.ok(!inspect(s, id, "report", vin));
  reply(s, id, "insist");
  assert.ok(!can(s, id, "rollback"));
  assert.ok(inspect(s, id, "report", vin));
  assert.ok(can(s, id, "rollback") && can(s, id, "explain"));
  const saved = migrate(structuredClone(s));
  assert.ok(!inspect(saved, id, "report", vin));
  assert.equal(saved.cash, 849500);
  assert.equal(saved.minute, 570);
  assert.deepEqual(saved.reports, s.reports);
  const e = file(s, id).results.rollback;
  assert.equal(e.car, id);
  assert.equal(e.minute, 570);
  assert.equal(e.day, 1);
  assert.ok(inspect(s, id, "note", "rollback"));
  assert.ok(!inspect(s, id, "note", "engine"));
});
test("Сверка маркировки и отказ от сервиса не смешивают две истории", () => {
  const id = "mazda3",
    s = visit(id),
    v = vehicles[id];
  reply(s, id, "vin");
  assert.ok(inspect(s, id, "report", v.given));
  assert.ok(!can(s, id, "wrong"));
  assert.ok(!inspect(s, id, "report", v.vin));
  const before = s.minute;
  assert.ok(inspect(s, id, "service"));
  assert.equal(s.minute, before);
  assert.equal(s.cash, 849500);
  assert.deepEqual(s.defects, []);
  assert.ok(inspect(s, id, "docs"));
  assert.ok(can(s, id, "wrong"));
  assert.ok(inspect(s, id, "report", v.vin));
  assert.notEqual(
    s.reports[v.given].restrictions,
    s.reports[v.vin].restrictions,
  );
  const meta = { achievements: [], endings: [] };
  awards(s, meta);
  assert.ok(meta.achievements.includes("check"));
  assert.deepEqual(awards(s, meta), []);
});
test("SlayScan показывает симптом, сервис подтверждает причину, торг доступен по смете", () => {
  const id = "passat",
    s = visit(id);
  assert.equal(s.minute, 615);
  assert.ok(inspect(s, id, "scan"));
  assert.equal(s.minute, 635);
  assert.equal(file(s, id).scan.temp.at(-1), 118);
  assert.equal(s.defects.length, 0);
  assert.ok(can(s, id, "hot") && !can(s, id, "estimate"));
  assert.ok(inspect(s, id, "service"));
  assert.equal(s.minute, 695);
  assert.equal(s.cash, 845500);
  assert.ok(!inspect(s, id, "service"));
  assert.ok(s.flags.includes("contradiction"));
  assert.equal(file(s, id).known["passat-Охлаждение"].cost, 14500);
  assert.ok(!s.reports[vehicles[id].vin]);
  reply(s, id, "estimate");
  assert.equal(s.prices[id], 495000);
  assert.ok(!can(s, id, "deal"));
});
test("Денег и времени должно хватать, граница 21:00 включительно", () => {
  const id = "focus",
    s = visit(id);
  s.cash = 4499;
  const minute = s.minute;
  assert.ok(!inspect(s, id, "service"));
  assert.equal(s.minute, minute);
  s.cash = 4500;
  s.minute = 1201;
  assert.ok(!inspect(s, id, "service"));
  assert.equal(s.cash, 4500);
  assert.ok(quote(s, id, "service").tomorrow);
  s.minute = 1200;
  assert.ok(inspect(s, id, "service"));
  assert.equal(s.minute, 1260);
  assert.equal(s.cash, 0);
  assert.ok(act(s, "nextDay"));
  assert.equal(s.minute, 540);
  assert.ok(!inspect(s, id, "service"));
});
test("Шесть автомобилей, девять зон, повторные проверки и сохранение результатов", () => {
  for (const id of Object.keys(vehicles)) {
    const s = visit(id);
    for (const key of [
      ...Object.keys(zones),
      "scan",
      "paint",
      "drive",
      "start",
      "suspension",
    ]) {
      const before = s.minute;
      assert.ok(inspect(s, id, key), id + key);
      assert.equal(
        s.minute - before,
        { scan: 20, start: 20, suspension: 20, drive: 30 }[key] ?? 10,
      );
      assert.ok(!inspect(s, id, key));
    }
    assert.ok(valid(s));
    assert.deepEqual(migrate(JSON.parse(JSON.stringify(s))).checks, s.checks);
    assert.equal(s.flags.includes("conditional"), id === "rio");
    assert.ok(!s.flags.includes("estimate:" + id));
    assert.ok(inspect(s, id, "leave"));
    assert.ok(!inspect(s, id, "service"));
  }
});
test("Миграция v2 сохраняет чат, цены, финал и метапрогресс", (t) => {
  const old = start("sera");
  reply(old, "sera", "owners");
  reply(old, "sera", "deal");
  old.schemaVersion = 2;
  delete old.reports;
  delete old.checks;
  delete old.scanFaults;
  old.ending = "00";
  const meta = { achievements: ["smart", "hello"], endings: ["00"] };
  const db = new Map([
    ["nebit.campaign", JSON.stringify(old)],
    ["nebit.meta", JSON.stringify(meta)],
  ]);
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k) => db.get(k) ?? null,
      setItem: (k, v) => db.set(k, v),
    },
  });
  t.after(() => delete globalThis.localStorage);
  const store = createStore((msg) => assert.equal(msg, ""));
  assert.equal(store.state.schemaVersion, 4);
  assert.deepEqual(store.state.chats, old.chats);
  assert.deepEqual(store.state.prices, old.prices);
  assert.equal(store.state.ending, "00");
  store.reset();
  assert.deepEqual(store.meta, meta);
});
test("Коды сканера не открывают точную причину и не дублируют награды", () => {
  const meta = { endings: [], achievements: [] };
  const s = visit("rio");
  assert.ok(inspect(s, "rio", "scan"));
  assert.ok(!file(s, "rio").known);
  assert.ok(!file(s, "rio").results.scan.text.includes("катуш"));
  awards(s, meta);
  assert.ok(meta.achievements.includes("quantum"));
  assert.ok(!meta.achievements.includes("tech"));
  assert.deepEqual(awards(s, meta), []);
  const clean = visit("sera");
  assert.ok(inspect(clean, "sera", "scan"));
  assert.deepEqual(file(clean, "sera").scan.codes, []);
});
test("Открытие вложения даёт номер, а стоимость ремонта появляется только после сервиса", () => {
  const s = start("corolla");
  assert.ok(act(s, "reply", "corolla", "papers3"));
  assert.deepEqual(file(s, "corolla").numbers, []);
  flush(s);
  assert.deepEqual(file(s, "corolla").numbers, [vehicles.corolla.vin]);
  reply(s, "corolla", "visit");
  assert.ok(inspect(s, "corolla", "travel"));
  assert.ok(inspect(s, "corolla", "left"));
  assert.equal(file(s, "corolla").known["corolla-Кузов"].cost, null);
  assert.ok(inspect(s, "corolla", "service"));
  assert.equal(file(s, "corolla").known["corolla-Кузов"].cost, 11000);
});
