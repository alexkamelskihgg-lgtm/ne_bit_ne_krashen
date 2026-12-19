import test from "node:test";
import assert from "node:assert/strict";
import { initial, migrate } from "../src/core/state.js";
import { act, awards } from "../src/systems/story.js";
import {
  cars,
  nodes,
  active,
  reports,
  vehicles,
} from "../src/systems/rotation.js";
import { asking } from "../src/systems/garage.js";
const run = (s, ...args) => assert.ok(act(s, ...args), args.join(" "));
test("Рынок 30 дней, независимые документы, возврат, продажа другому и события без повторов", () => {
  let s = initial();
  run(s, "start");
  assert.equal(act(s, "buy", "lot2", 600000), false);
  const vins = new Set();
  for (const c of cars) {
    const v = vehicles[c.id];
    assert.ok(
      !vins.has(v.vin) &&
        reports[v.vin] &&
        (v.issues.length || ["shest", "gs"].includes(c.id)),
    );
    vins.add(v.vin);
    if (v.given) assert.ok(reports[v.given]);
    for (const node of Object.values(nodes).filter((n) => n.who === c.id)) {
      for (const target of [
        node.menu,
        node.then,
        ...(node.options || []).map((o) => o.next),
      ].filter(Boolean))
        assert.equal(nodes[target].who, c.id);
    }
  }
  while (s.day < 30) {
    run(s, "nextDay");
    const id = "lot" + s.day;
    run(s, "contact", id);
    for (let n = 0; n < 5; n++) run(s, "tick");
    run(s, "reply", id, "vin");
    for (let n = 0; n < 5; n++) run(s, "tick");
    if (s.day === 7) {
      assert.equal(s.market.lot3.status, "expired");
      assert.equal(act(s, "buy", "lot3", asking(s, "lot3")), false);
    }
    if (s.day === 9) {
      assert.equal(s.market.lot3.status, "active");
      assert.equal(s.market.lot4.status, "sold");
      assert.ok(s.market.lot3.history.length >= 2);
      run(s, "buy", "lot3", asking(s, "lot3"));
    }
    s = migrate(JSON.parse(JSON.stringify(s)));
  }
  assert.equal(s.owned.lot3.id, "lot3");
  assert.ok(
    active(
      s,
      cars.find((c) => c.id === "panda"),
    ),
  );
  assert.ok(s.encounters.length >= 9);
  for (const key of ["day", "id"])
    assert.equal(
      new Set(s.encounters.map((e) => e[key])).size,
      s.encounters.length,
    );
});
test("Метапрогресс v4, друзья и новые награды без дублей", () => {
  const s = initial(),
    meta = { achievements: ["old"], endings: ["00"] };
  run(s, "start");
  s.day = 12;
  s.schemaVersion = 4;
  for (const field of [
    "quests",
    "market",
    "away",
    "encounters",
    "parser",
    "peopleSerial",
  ])
    delete s[field];
  const a = migrate(s);
  assert.equal(a.schemaVersion, 7);
  assert.equal(a.day, 12);
  run(a, "reply", "rus", "side-yes");
  run(a, "scooter");
  assert.equal(awards(a, meta).length, 2);
  assert.equal(awards(migrate(a), meta).length, 0);
  assert.deepEqual(meta.endings, ["00"]);
  assert.ok(meta.achievements.includes("old"));
});
