import { cars } from "./rotation.js";
import guests from "../data/guests.json" with { type: "json" };
import { guestProfile, profile, phrase } from "./people.js";
import types from "../data/buyers.json" with { type: "json" };
import friends from "../data/friends.json" with { type: "json" };
export const ids = {
  alex: 1,
  katya: 2,
  rus: 3,
  vov: 4,
  dima: 5,
  igor: 6,
  dan: 7,
  shar: 8,
};
export function sellerPerson(car) {
  const guest = guests.find((g) => g.npc === car.npc);
  if (guest) return guestProfile(guest);
  const n = cars.indexOf(car);
  return profile(
    n,
    {},
    { name: car.seller, gender: car.gender || "m", npc: car.npc ?? 200 + n },
  );
}
// Existing keys remain negotiation IDs for contracts and garage links.
export function syncContacts(s, legacy = 0) {
  for (const [key, c] of Object.entries(s.chats)) {
    if (c.node === "group") continue;
    if (!c.npc) {
      const seller = cars.find((x) => x.id === key);
      if (ids[key]) c.npc = ids[key];
      else if (seller) {
        c.person ??= sellerPerson(seller);
        c.npc = sellerPerson(seller).npc;
      } else if (c.buyer) {
        const p = c.person;
        const template = types[c.buyer.index];
        // v5 reused named templates for early contacts. Later serials describe independent profiles.
        const fixed =
          legacy === 4 ||
          (p.serial < 6 &&
            ["name", "gender", "role", "line", "budget"].every(
              (field) => p[field] === template?.[field],
            ));
        c.npc =
          p.npc ??
          (fixed
            ? 100 + c.buyer.index
            : Number.isInteger(p.serial)
              ? 10000 + p.serial
              : ++s.anonymous);
        const existing = s.people[c.npc];
        if (
          existing &&
          ["name", "gender", "role"].some((k) => existing[k] !== p[k])
        )
          c.npc = ++s.anonymous;
      }
      if (c.person) c.person.npc = c.npc;
      const person = (s.people[c.npc] ??= {
        ...(c.person || {
          name: friends[key].name,
          gender: key === "katya" ? "f" : "m",
        }),
        npc: c.npc,
        attitude: 0,
      });
      if (!legacy) c.attitude = person.attitude;
      c.previous = legacy ? 0 : c.attitude;
    }
    const person = s.people[c.npc];
    if (!person) continue;
    person.attitude += c.attitude - c.previous;
    if (c.blocked) person.blocked = true;
    for (let i = c.indexed ?? 0; i < c.history.length; i++) {
      const m = c.history[i];
      m.seq ??= ++s.sequence;
      if (!m.out && m.text === "Держите, личные данные закрыл.")
        m.text = phrase(person, "Держите, личные данные закрыл{|а}.");
    }
    c.indexed = c.history.length;
  }
  for (const c of Object.values(s.chats)) {
    const p = s.people[c.npc];
    if (!p) continue;
    c.previous = c.attitude = p.attitude;
    if (p.blocked) c.closed = c.blocked = true;
  }
}
export function conversations(s) {
  const groups = new Map();
  for (const [key, c] of Object.entries(s.chats)) {
    const id = c.npc ?? key;
    if (!groups.has(id))
      groups.set(id, { sessions: [], unread: 0, messages: [] });
    const g = groups.get(id);
    g.sessions.push(key);
    g.unread += c.unread;
    if (!g.key || c.order > s.chats[g.key].order) g.key = key;
    for (const m of c.history) g.messages.push({ key, m });
  }
  for (const g of groups.values())
    g.messages.sort(
      (a, b) =>
        a.m.day - b.m.day || a.m.minute - b.m.minute || a.m.seq - b.m.seq,
    );
  return [...groups.values()].sort(
    (a, b) => s.chats[b.key].order - s.chats[a.key].order,
  );
}
