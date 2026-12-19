import references from "../data/references.json" with { type: "json" };
import { populate } from "./catalog.js";
import originals from "../data/cars.json" with { type: "json" };
import checks from "../data/vehicles.json" with { type: "json" };
import history from "../data/reports.json" with { type: "json" };
import dialogues from "../data/dialogues.json" with { type: "json" };
import names from "../data/people.json" with { type: "json" };

export const cars = [...originals],
  vehicles = { ...checks },
  reports = { ...history },
  nodes = { ...dialogues };
// Stable keys let a saved conversation resolve before the campaign is loaded.
for (let day = 2; day <= 30; day++) {
  const base =
    day % 7 === 0
      ? "sera"
      : ["corolla", "focus", "passat", "rio", "corolla", "mazda3"][day % 6];
  const original = originals.find((c) => c.id === base),
    v = checks[base],
    id = "lot" + day;
  const gender = original.gender || "m",
    seller = names[gender][(day * 5) % names[gender].length];
  const c = {
    ...original,
    base,
    id,
    seller,
    from: day,
    price: original.price + 1000 * (((day * 7) % 25) + 6),
  };
  cars.push(c);
  const numbers = [...new Set([v.vin, v.given].filter(Boolean))];
  function clone(value) {
    if (typeof value === "string") {
      for (const n of numbers) value = value.replaceAll(n, n + "-" + day);
      return value.replaceAll(base, id);
    }
    if (Array.isArray(value)) return value.map(clone);
    if (value && typeof value === "object")
      return Object.fromEntries(
        Object.entries(value).map(([k, x]) => [clone(k), clone(x)]),
      );
    return value;
  }
  vehicles[id] = clone(v);
  for (const n of numbers) reports[clone(n)] = clone(history[n]);
  for (const [key, node] of Object.entries(dialogues))
    if (node.who === base) nodes[clone(key)] = clone(node);
  const first = nodes[id + ".start"].messages;
  first[0] = first[0].replace(/^(Здравствуйте|Добрый день|Привет)[!.] /, "");
  first.unshift(names.sellers[(cars.length - 1) % 10]);
}
populate({ cars, vehicles, reports, nodes });
const themed = cars.filter((c) => references[c.id]);
for (const c of themed) {
  const [tag, line] = references[c.id];
  c.tag = tag;
  c.description += " " + line;
}
// Only ordinary listings may return or start early. Never revive sold cars.
function fillReferences(s) {
  let count = themed.filter((c) => active(s, c)).length;
  const eligible = themed
    .filter(
      (c) =>
        c.tag !== "rare_easter_egg" &&
        !s.owned[c.id] &&
        !active(s, c) &&
        s.market[c.id]?.status !== "sold",
    )
    .sort((a, b) => Math.abs(a.from - s.day) - Math.abs(b.from - s.day));
  for (const c of eligible) {
    if (count >= 2) break;
    const lot = (s.market[c.id] ??= {
      history: [{ day: s.day, price: c.price }],
    });
    lot.status = "active";
    lot.featured = s.day;
    count++;
  }
}
export function active(s, c) {
  return (
    !!c && !s.owned[c.id] && (!c.from || s.market[c.id]?.status === "active")
  );
}
export function updateMarket(s) {
  for (const c of cars) {
    if (!c.from || s.owned[c.id]) continue;
    if (s.day < c.from) {
      if (s.market[c.id])
        s.market[c.id].status =
          s.market[c.id].featured === s.day ? "active" : "expired";
      continue;
    }
    const age = s.day - c.from;
    const lot = (s.market[c.id] ??= {
      history: [{ day: c.from, price: c.price }],
    });
    lot.status =
      lot.featured === s.day ||
      age < 4 ||
      (c.from % 3 === 0 && age >= 6 && age < 9)
        ? "active"
        : c.from % 3 === 1
          ? "sold"
          : "expired";
    if (age >= 2 && s.prices[c.id] === undefined)
      s.prices[c.id] = c.price - 5000;
    const price = s.prices[c.id] ?? c.price;
    if (lot.history.at(-1).price !== price)
      lot.history.push({ day: s.day, price });
  }
  fillReferences(s);
}
