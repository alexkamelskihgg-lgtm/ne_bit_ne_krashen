import test from "node:test";
import assert from "node:assert/strict";
import { initial, valid, createStore } from "../src/core/state.js";
import { selectCars } from "../src/systems/market.js";
import cars from "../src/data/cars.json" with { type: "json" };
test("Проверка версии и границ рабочего дня", () => {
  assert.ok(valid(initial()));
  for (const patch of [
    { schemaVersion: 5 },
    { day: 31 },
    { minute: 1261 },
    { minute: 539 },
    { cash: -1 },
    { favorites: null },
  ])
    assert.equal(valid({ ...initial(), ...patch }), false);
});
test("Совместные фильтры и граничные значения", () => {
  assert.deepEqual(
    selectCars(
      cars,
      {
        brand: "Toyota",
        min: "495000",
        max: "495000",
        mileage: "247500",
        starred: true,
      },
      ["corolla"],
    ).map((c) => c.id),
    ["corolla"],
  );
  assert.equal(selectCars(cars, { mileage: "0" }, []).length, 0);
});
test("Восстановление, переключение избранного и сброс", (t) => {
  let raw = "{";
  let meta = null;
  Object.defineProperty(globalThis, "localStorage", {
    configurable: true,
    value: {
      getItem: (k) => (k === "nebit.meta" ? meta : raw),
      setItem: (k, s) => (k === "nebit.meta" ? (meta = s) : (raw = s)),
    },
  });
  t.after(() => delete globalThis.localStorage);
  let warning;
  const load = () => createStore((text) => (warning = text));
  const store = load();
  assert.ok(warning);
  store.toggle("sera");
  assert.deepEqual(load().state.favorites, ["sera"]);
  store.toggle("sera");
  assert.deepEqual(load().state.favorites, []);
  raw = JSON.stringify({ ...initial(), day: 7, cash: 400000 });
  assert.equal(load().state.day, 7);
  load().reset();
  assert.deepEqual(load().state, initial());
});
