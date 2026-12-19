import test from "node:test";
import assert from "node:assert/strict";
import { initial, migrate } from "../src/core/state.js";
import { act, awards } from "../src/systems/story.js";
import {
  cars,
  vehicles,
  active,
  updateMarket,
} from "../src/systems/rotation.js";
import { asking, work } from "../src/systems/garage.js";
const run = (s, ...a) => assert.ok(act(s, ...a), a.join(" "));
test("72 сценария от выписки до продажи, с ремонтом и проверкой флагов", () => {
  const all = cars.filter((c) => c.photo >= 100);
  assert.equal(all.length, 72);
  const meta = { achievements: [], endings: [] };
  for (const c of all) {
    const id = c.id,
      v = vehicles[id];
    let s = initial();
    s.cash = 6000000;
    s.day = c.from;
    run(s, "start");
    run(s, "contact", id);
    function tick() {
      for (let i = 0; i < 5; i++) run(s, "tick");
    }
    tick();
    for (const k of ["tech", "papers3", "visit"]) {
      run(s, "reply", id, k);
      tick();
    }
    const paper = s.chats[id].history.find((m) => m.document);
    assert.ok(paper.document.includes(v.vin));
    assert.match(paper.text, c.gender === "f" ? /закрыла\./ : /закрыл\./);
    run(s, "inspect", id, { key: "report", code: v.vin });
    assert.equal(s.reports[v.vin].owners, c.owners);
    for (const key of ["travel", "docs", "scan", "drive", "service"])
      run(s, "inspect", id, { key });
    if (v.issues.length) run(s, "reply", id, "estimate");
    tick();
    run(s, "buy", id, asking(s, id));
    s = migrate(JSON.parse(JSON.stringify(s)));
    for (const d of v.issues) {
      assert.ok(work(d, "service", s, id));
      run(s, "order", id, { issue: d.id, method: "service" });
    }
    while (s.owned[id].jobs.length) {
      if (s.day === 30) run(s, "wait", s.owned[id].jobs[0].minutes);
      else run(s, "nextDay");
    }
    assert.equal(s.owned[id].issues.length, 0);
    run(s, "list", id, {
      text: "После ремонта",
      template: "short",
      price: c.price,
      disclosed: [],
      negotiable: true,
    });
    run(s, "quick", id);
    const k = s.owned[id].contacts.at(-1);
    run(s, "reply", k, "accept");
    run(s, "sell", k, s.chats[k].buyer.offer);
    awards(s, meta);
  }
  for (const id of ["meat", "mundo", "tofu"])
    assert.ok(meta.achievements.includes(id));
});
test("Каждый день есть бюджетное предложение", () => {
  const s = initial();
  for (s.day = 1; s.day <= 30; s.day++) {
    updateMarket(s);
    assert.ok(
      cars.some((c) => active(s, c) && asking(s, c.id) <= 350000),
      "День " + s.day,
    );
  }
});
