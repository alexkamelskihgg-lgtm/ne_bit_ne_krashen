import test from "node:test";
import assert from "node:assert/strict";
import { initial, migrate, valid } from "../src/core/state.js";
import { act, awards } from "../src/systems/story.js";
import {
  pay,
  asking,
  costs,
  known,
  stats,
  valuation,
} from "../src/systems/garage.js";

function start() {
  const s = initial();
  act(s, "start");
  return s;
}
function run(s, ...args) {
  assert.ok(act(s, ...args), JSON.stringify(args));
}
function bought(id) {
  const s = start();
  run(s, "buy", id, asking(s, id));
  return s;
}
const check = (s, id, key) => run(s, "inspect", id, { key });
function publish(s, id, price, disclosed = [], template = "short") {
  run(s, "list", id, {
    price,
    disclosed,
    template,
    negotiable: true,
    text: "Осмотр по договорённости",
  });
  assert.equal(s.owned[id].contacts.length, 0);
  run(s, "wait", 120);
  return s.owned[id].contacts[0];
}
function sell(s, key) {
  run(s, "reply", key, "accept");
  const price = s.chats[key].buyer.offer;
  run(s, "sell", key, price);
  assert.ok(!act(s, "sell", key, price));
  return price;
}
const reload = (s) => migrate(JSON.parse(JSON.stringify(s)));
test("Цена, баланс, час на покупку и защита от дублей", () => {
  const s = start();
  s.prices.corolla = 455000;
  assert.ok(!act(s, "buy", "corolla", 495000));
  s.minute = 1201;
  assert.ok(!act(s, "buy", "corolla", 455000));
  s.minute = 1200;
  run(s, "buy", "corolla", 455000);
  assert.equal(s.minute, 1260);
  assert.equal(s.cash, 395000);
  run(s, "nextDay");
  assert.ok(!act(s, "buy", "corolla", 455000));
  assert.ok(!pay(s, "other", -400000, null, "test"));
  assert.equal(s.ledger.length, 1);
  assert.equal(stats(s).profit, 0);
});
test("Расширения оплачиваются по отдельности и не меняют автомобили", () => {
  const s = bought("focus");
  pay(s, "other", 3000000, null, "Тест");
  run(s, "buy", "corolla", 495000);
  assert.ok(!act(s, "buy", "rio", 755000));
  const before = structuredClone(s.owned),
    cash = s.cash;
  for (const n of [2, 4, 6]) {
    run(s, "expand", n);
    assert.ok(!act(s, "expand", n));
  }
  assert.equal(s.cash, cash - 580000);
  assert.deepEqual(s.owned, before);
  assert.equal(s.capacity, 8);
  assert.ok(!act(s, "expand", 8));
});
test("Очередь сервиса переживает загрузку. Связанная неисправность открывается только при ремонте", () => {
  let s = bought("passat");
  assert.equal(known(s, "passat").length, 0);
  assert.equal(reload(s).owned.passat.issues.length, 4);
  check(s, "passat", "service");
  assert.equal(known(s, "passat").length, 2);
  for (const d of known(s, "passat"))
    run(s, "order", "passat", { issue: d.id, method: "service" });
  assert.ok(!act(s, "list", "passat", {}));
  const cash = s.cash;
  run(s, "nextDay");
  s = reload(s);
  run(s, "nextDay");
  assert.equal(s.owned.passat.jobs.length, 2);
  run(s, "wait", 120);
  assert.equal(s.owned.passat.jobs.length, 1);
  assert.ok(known(s, "passat").some((d) => d.category === "Мотор"));
  run(s, "nextDay");
  run(s, "nextDay");
  run(s, "wait", 120);
  assert.equal(s.owned.passat.repairs.length, 2);
  assert.equal(s.cash, cash);
  assert.ok(
    !act(s, "order", "passat", { issue: "passat-Кузов", method: "service" }),
  );
});
test("Самостоятельный ремонт и прибыль с учётом всех затрат", () => {
  let s = bought("corolla");
  check(s, "corolla", "service");
  const value = valuation(s, "corolla");
  const job = { issue: "corolla-Кузов", method: "self" };
  run(s, "order", "corolla", job);
  assert.ok(!act(s, "order", "corolla", job));
  assert.equal(s.manual, 1);
  assert.ok(valuation(s, "corolla") > value);
  const key = publish(s, "corolla", 560000, ["corolla-Подвеска"]);
  run(s, "reply", key, "truth");
  run(s, "reply", key, "counter");
  assert.ok(!act(s, "reply", key, "counter"));
  s = reload(s);
  const price = sell(s, key);
  assert.equal(s.garage.length, 0);
  assert.equal(stats(s).profit, price - 495000 - 4500 - 6050);
  assert.equal(s.cash, 850000 + stats(s).profit);
  assert.equal(s.ledger.length, 4);
  assert.deepEqual(s.claims, []);
  assert.equal(s.reputation, 52);
  assert.equal(reload(s).trades.length, 2);
});
test("Покупка вслепую, обнаружение серьёзной неисправности и убыток", () => {
  const s = bought("passat");
  const key = publish(s, "passat", 475000);
  run(s, "reply", key, "avoid");
  run(s, "reply", key, "allow");
  assert.ok(known(s, "passat").length);
  assert.equal(s.reputation, 50);
  run(s, "reply", key, "admit");
  sell(s, key);
  assert.ok(stats(s).profit < -100000);
  const meta = { achievements: [], endings: [] };
  awards(s, meta);
  assert.ok(
    meta.achievements.includes("loss") && meta.achievements.includes("junk"),
  );
});
test("Проверка покупателя выявляет обман и не штрафует за раскрытый дефект", () => {
  for (const hidden of [true, false]) {
    const s = bought("corolla");
    check(s, "corolla", "service");
    publish(
      s,
      "corolla",
      530000,
      hidden ? [] : known(s, "corolla").map((d) => d.id),
    );
    run(s, "wait", 120);
    const k = s.owned.corolla.contacts[1];
    run(s, "reply", k, hidden ? "lie" : "truth");
    run(s, "reply", k, "allow");
    assert.equal(s.reputation, hidden ? 46 : 50);
    assert.equal(s.chats[k].closed === true, hidden);
  }
});
test("Отложенная претензия срабатывает один раз, деньги повторно не начисляются", () => {
  let s = bought("rio");
  check(s, "rio", "service");
  const k = publish(s, "rio", 650000);
  run(s, "reply", k, "lie");
  sell(s, k);
  const cash = s.cash;
  run(s, "nextDay");
  run(s, "nextDay");
  run(s, "wait", 300);
  assert.equal(s.reputation, 45);
  s = reload(s);
  run(s, "nextDay");
  assert.equal(s.reputation, 45);
  assert.equal(s.cash, cash);
});
test("Выгодная продажа Sera без ремонта, естественный износ и категория kei", () => {
  const s = start();
  s.prices.sera = 780000;
  run(s, "buy", "sera", 780000);
  check(s, "sera", "left");
  publish(s, "sera", 875000);
  run(s, "wait", 120);
  const key = s.owned.sera.contacts[0];
  run(s, "reply", key, "truth");
  if (s.chats[key].buyer.stage === "inspect") run(s, "reply", key, "allow");
  sell(s, key);
  assert.ok(stats(s).profit > 0);
  assert.ok(!s.flags.includes("trade:kei"));
  assert.equal(s.claims.length, 0);
});
test("Миграция v3 восстанавливает старые расходы без повторных списаний", () => {
  const s = start();
  run(s, "contact", "corolla");
  run(s, "tick");
  run(s, "reply", "corolla", "vin");
  run(s, "tick");
  run(s, "inspect", "corolla", { key: "report", code: "ИГРА-TC-006" });
  s.schemaVersion = 3;
  for (const k of ["ledger", "owned", "claims", "trades"]) delete s[k];
  const upgraded = reload(s);
  assert.ok(valid(upgraded));
  assert.equal(upgraded.cash, 849500);
  assert.equal(costs(upgraded, "corolla").checks, 500);
  assert.equal(reload(upgraded).ledger.length, 1);
});
test("Последний день и нулевой баланс с активами", () => {
  const s = start();
  s.cash = 495000;
  run(s, "buy", "corolla", 495000);
  assert.equal(s.cash, 0);
  assert.ok(stats(s).assets > 0 && !s.finished);
  s.day = 30;
  run(s, "finish");
  assert.equal(s.day, 30);
  assert.ok(s.finished && !act(s, "nextDay") && !act(s, "wait", 20));
});

test("Просроченная договорённость не приносит денег, повторная загрузка не меняет репутацию", () => {
  let s = bought("corolla");
  const k = publish(s, "corolla", 525000);
  run(s, "reply", k, "truth");
  run(s, "reply", k, "accept");
  const price = s.chats[k].buyer.offer;
  run(s, "nextDay");
  run(s, "nextDay");
  run(s, "wait", 180);
  assert.equal(s.reputation, 48);
  s = reload(s);
  assert.ok(!act(s, "sell", k, price));
  assert.equal(stats(s).revenue, 0);
  run(s, "nextDay");
  assert.equal(s.reputation, 48);
});
test("Снятие, изменение цены и запрет двойного заказа", () => {
  const s = bought("corolla");
  check(s, "corolla", "service");
  const k = publish(s, "corolla", 535000);
  const job = { issue: "corolla-Кузов", method: "service" };
  assert.ok(!act(s, "order", "corolla", job));
  run(s, "list", "corolla", {
    price: 530000,
    disclosed: [],
    template: "full",
    negotiable: true,
    text: "Изменено",
  });
  assert.ok(s.chats[k].closed);
  run(s, "withdraw", "corolla");
  run(s, "order", "corolla", job);
  const paid = s.cash;
  assert.ok(!act(s, "order", "corolla", job));
  assert.equal(paid, s.cash);
});
test("Повторный контроль сохраняет старые показания и не возвращает устранённую неисправность", () => {
  const s = bought("passat");
  check(s, "passat", "scan");
  check(s, "passat", "service");
  run(s, "order", "passat", { issue: "passat-Охлаждение", method: "self" });
  check(s, "passat", "scan");
  const f = reload(s).checks.passat;
  assert.equal(new Set(s.evidence).size, s.evidence.length);
  assert.equal(f.oldScans[0].temp.at(-1), 118);
  assert.deepEqual(f.scan.codes, []);
  assert.ok(!f.known["passat-Охлаждение"]);
});
